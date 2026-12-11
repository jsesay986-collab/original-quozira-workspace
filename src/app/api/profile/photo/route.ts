import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireActiveProfile } from "@/lib/auth/guards";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bucketName = "quozira-profile-photos";
const maxPhotoSize = 2 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function matchesMagicBytes(contentType: string, bytes: Uint8Array) {
  if (contentType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (contentType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  return (
    contentType === "image/webp" &&
    bytes.length >= 12 &&
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
  );
}

function isInvalidImageError(error: unknown): error is Error {
  return (
    error instanceof Error &&
    /input buffer|input file|unsupported|corrupt|invalid image|premature end/i.test(
      error.message
    )
  );
}

export async function POST(request: NextRequest) {
  if (!areProfileFeaturesEnabled()) {
    return NextResponse.json(
      { message: "Profile photos are unavailable until the reviewed database changes are enabled." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }

  const profile = await requireActiveProfile();
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxPhotoSize + 64 * 1024) {
    return NextResponse.json(
      { message: "The upload request exceeds the 2 MB photo limit." },
      { status: 413, headers: { "cache-control": "no-store" } }
    );
  }

  const formData = await request.formData();
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size < 1 || photo.size > maxPhotoSize) {
    return NextResponse.json(
      { message: "Choose a non-empty photo no larger than 2 MB." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  const expectedFormat = allowedTypes.get(photo.type);
  if (!expectedFormat) {
    return NextResponse.json(
      { message: "Only JPEG, PNG and WebP photos are allowed." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  const inputBytes = new Uint8Array(await photo.arrayBuffer());
  if (!matchesMagicBytes(photo.type, inputBytes)) {
    return NextResponse.json(
      { message: "The photo content does not match its declared image type." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  let encodedPhoto: Buffer;
  try {
    const image = sharp(inputBytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat) {
      return NextResponse.json(
        { message: "The photo content does not match its declared image type." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }

    encodedPhoto = await sharp(inputBytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    })
      .rotate()
      .resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    if (isInvalidImageError(error)) {
      return NextResponse.json(
        { message: "The selected file is not a valid supported image." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    throw error;
  }

  if (encodedPhoto.byteLength === 0 || encodedPhoto.byteLength > maxPhotoSize) {
    return NextResponse.json(
      { message: "The processed photo is empty or exceeds the safe size limit." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  const storagePath = `${randomUUID()}.webp`;
  if (!isUuid(storagePath.slice(0, -5))) {
    throw new Error("Could not generate an opaque photo storage name.");
  }

  const adminClient = createSupabaseAdminClient();
  const { error: uploadError } = await adminClient.storage
    .from(bucketName)
    .upload(storagePath, encodedPhoto, {
      contentType: "image/webp",
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data: previousPath, error: setPathError } = await adminClient.rpc(
    "set_profile_avatar_path_by_server",
    {
      target_profile_id: profile.id,
      actor_profile_id: profile.id,
      new_avatar_path: storagePath,
    }
  );

  if (setPathError) {
    const { error: removeError } = await adminClient.storage
      .from(bucketName)
      .remove([storagePath]);
    if (removeError) {
      const { error: queueError } = await adminClient
        .from("profile_photo_cleanup")
        .insert({ profile_id: profile.id, storage_path: storagePath });
      if (queueError) {
        throw new Error(
          `Profile photo update failed (${setPathError.code}); cleanup of the newly uploaded object also failed (${removeError.message}) and it could not be queued (${queueError.code}).`
        );
      }
      throw new Error(
        `Profile photo update failed (${setPathError.code}); the unused object is queued for Super Administrator cleanup.`
      );
    }
    throw setPathError;
  }

  let cleanupPending = false;
  if (previousPath) {
    const { error: removeError } = await adminClient.storage
      .from(bucketName)
      .remove([previousPath]);

    const { data: cleanupRow, error: cleanupLookupError } = await adminClient
      .from("profile_photo_cleanup")
      .select("id")
      .eq("storage_path", previousPath)
      .is("cleaned_at", null)
      .maybeSingle();
    if (cleanupLookupError) {
      throw cleanupLookupError;
    }
    if (!cleanupRow) {
      throw new Error("The replaced photo has no cleanup record.");
    }

    if (removeError) {
      const { error: queueUpdateError } = await adminClient
        .from("profile_photo_cleanup")
        .update({ last_error: removeError.message })
        .eq("id", cleanupRow.id);
      if (queueUpdateError) {
        throw new Error(
          `The new photo is saved; deletion of its replaced photo failed (${removeError.message}) and the cleanup error could not be recorded (${queueUpdateError.message}).`
        );
      }
      cleanupPending = true;
    } else {
      const { error: markCleanedError } = await adminClient
        .from("profile_photo_cleanup")
        .update({ cleaned_at: new Date().toISOString(), last_error: null })
        .eq("id", cleanupRow.id);
      if (markCleanedError) {
        throw new Error(
          `The new photo is saved and the old object was removed, but its cleanup record could not be marked complete: ${markCleanedError.message}`
        );
      }
    }
  }

  revalidatePath("/profile");
  revalidatePath("/portal/account");
  revalidatePath("/admin");
  revalidatePath("/finance");

  return NextResponse.json(
    {
      message: cleanupPending
        ? "Photo saved. The replaced photo is recorded for cleanup; a Super Administrator can retry cleanup from Staff."
        : "Profile photo saved.",
    },
    { status: cleanupPending ? 202 : 200, headers: { "cache-control": "no-store" } }
  );
}
