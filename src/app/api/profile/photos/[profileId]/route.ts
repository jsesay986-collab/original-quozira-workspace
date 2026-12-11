import { NextRequest, NextResponse } from "next/server";
import { requireActiveProfile } from "@/lib/auth/guards";
import { recordAuditEvent } from "@/lib/auth/audit";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const bucketName = "quozira-profile-photos";
const profileIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ profileId: string }> }
) {
  if (!areProfileFeaturesEnabled()) {
    return NextResponse.json(
      { error: "Profile photos are not enabled." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }

  const { profileId } = await params;
  if (!profileIdPattern.test(profileId)) {
    return NextResponse.json(
      { error: "Profile photo not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  const actor = await requireActiveProfile();
  const supabase = await createSupabaseServerClient();
  const { data: canView, error: authorizationError } = await supabase.rpc(
    "can_view_profile_avatar",
    { target_profile_id: profileId }
  );
  if (authorizationError) {
    throw authorizationError;
  }
  if (!canView) {
    return NextResponse.json(
      { error: "Profile photo not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("avatar_path")
    .eq("id", profileId)
    .eq("status", "active")
    .maybeSingle();

  if (profileError) {
    throw profileError;
  }
  if (!profile?.avatar_path) {
    return NextResponse.json(
      { error: "Profile photo not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "profile.photo_downloaded",
      entity_type: "profile",
      entity_id: profileId,
    },
    adminClient
  );

  const { data: signedUrl, error: signingError } = await adminClient.storage
    .from(bucketName)
    .createSignedUrl(profile.avatar_path, 60);
  if (signingError) {
    throw signingError;
  }

  return NextResponse.redirect(signedUrl.signedUrl, {
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });
}
