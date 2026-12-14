"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import {
  assetSchema,
  assetUpdateSchema,
  attendeeSchema,
  canManageOffice,
  meetingSchema,
  meetingStatusSchema,
  rsvpSchema,
} from "@/lib/office/admin";
import { formString } from "@/lib/finance/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MEETINGS_PATH = "/admin/office";
const ASSETS_PATH = "/admin/office/assets";

function returnTo(
  path: string,
  message: string,
  kind: "success" | "error"
): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${path}?${query.toString()}`);
}

async function requireOfficeAccess(path: string, requireManager = false) {
  if (!isOfficeAdminEnabled()) {
    returnTo(
      path,
      "Office admin features are disabled until their database migration is applied and verified.",
      "error"
    );
  }
  const profile = await requireStaffProfile();
  if (requireManager && !canManageOffice(profile.role)) {
    returnTo(path, "Only managers and admins can perform this action.", "error");
  }
  const supabase = await createSupabaseServerClient();
  return { profile, supabase };
}

function toIso(local: string): string {
  return new Date(local).toISOString();
}

export async function createMeeting(formData: FormData) {
  const { profile, supabase } = await requireOfficeAccess(MEETINGS_PATH);
  const parsed = meetingSchema.safeParse({
    title: formString(formData, "title"),
    description: formString(formData, "description"),
    starts_at: formString(formData, "starts_at"),
    ends_at: formString(formData, "ends_at"),
    location: formString(formData, "location"),
    meeting_link: formString(formData, "meeting_link"),
  });

  if (!parsed.success) {
    returnTo(
      MEETINGS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid meeting.",
      "error"
    );
  }

  const attendeeIds = formData
    .getAll("attendee_ids")
    .map((v) => String(v))
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v));

  const { data: meeting, error } = await supabase
    .from("office_meetings")
    .insert({
      title: parsed.data.title,
      description: parsed.data.description,
      starts_at: toIso(parsed.data.starts_at),
      ends_at: toIso(parsed.data.ends_at),
      location: parsed.data.location,
      meeting_link: parsed.data.meeting_link,
      organizer_id: profile.id,
      created_by: profile.id,
    })
    .select("id")
    .single();

  if (error || !meeting) {
    returnTo(MEETINGS_PATH, error?.message ?? "Failed to create meeting.", "error");
  }

  const attendeeRows = [
    { meeting_id: meeting.id, profile_id: profile.id, rsvp: "accepted" as const },
    ...attendeeIds
      .filter((id) => id !== profile.id)
      .map((id) => ({
        meeting_id: meeting.id,
        profile_id: id,
        rsvp: "pending" as const,
      })),
  ];

  const { error: attendeeError } = await supabase
    .from("office_meeting_attendees")
    .insert(attendeeRows);

  if (attendeeError) {
    returnTo(MEETINGS_PATH, attendeeError.message, "error");
  }

  revalidatePath(MEETINGS_PATH);
  returnTo(MEETINGS_PATH, "Meeting scheduled.", "success");
}

export async function updateMeetingStatus(formData: FormData) {
  const { supabase } = await requireOfficeAccess(MEETINGS_PATH);
  const parsed = meetingStatusSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
  });

  if (!parsed.success) {
    returnTo(MEETINGS_PATH, "Invalid meeting update.", "error");
  }

  const { error } = await supabase
    .from("office_meetings")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id);

  if (error) returnTo(MEETINGS_PATH, error.message, "error");

  revalidatePath(MEETINGS_PATH);
  returnTo(
    MEETINGS_PATH,
    parsed.data.status === "cancelled"
      ? "Meeting cancelled."
      : parsed.data.status === "completed"
        ? "Meeting marked complete."
        : "Meeting reopened.",
    "success"
  );
}

export async function deleteMeeting(formData: FormData) {
  const { supabase } = await requireOfficeAccess(MEETINGS_PATH, true);
  const id = formString(formData, "id");
  if (!id) returnTo(MEETINGS_PATH, "Missing meeting id.", "error");

  const { error } = await supabase
    .from("office_meetings")
    .delete()
    .eq("id", id);

  if (error) returnTo(MEETINGS_PATH, error.message, "error");

  revalidatePath(MEETINGS_PATH);
  returnTo(MEETINGS_PATH, "Meeting deleted.", "success");
}

export async function addAttendee(formData: FormData) {
  const { supabase } = await requireOfficeAccess(MEETINGS_PATH);
  const parsed = attendeeSchema.safeParse({
    meeting_id: formString(formData, "meeting_id"),
    profile_id: formString(formData, "profile_id"),
  });

  if (!parsed.success) {
    returnTo(MEETINGS_PATH, "Invalid attendee.", "error");
  }

  const { error } = await supabase
    .from("office_meeting_attendees")
    .insert({
      meeting_id: parsed.data.meeting_id,
      profile_id: parsed.data.profile_id,
      rsvp: "pending",
    });

  if (error) returnTo(MEETINGS_PATH, error.message, "error");

  revalidatePath(MEETINGS_PATH);
  returnTo(MEETINGS_PATH, "Attendee added.", "success");
}

export async function removeAttendee(formData: FormData) {
  const { supabase } = await requireOfficeAccess(MEETINGS_PATH);
  const id = formString(formData, "id");
  if (!id) returnTo(MEETINGS_PATH, "Missing attendee id.", "error");

  const { error } = await supabase
    .from("office_meeting_attendees")
    .delete()
    .eq("id", id);

  if (error) returnTo(MEETINGS_PATH, error.message, "error");

  revalidatePath(MEETINGS_PATH);
  returnTo(MEETINGS_PATH, "Attendee removed.", "success");
}

export async function updateRsvp(formData: FormData) {
  const { supabase } = await requireOfficeAccess(MEETINGS_PATH);
  const parsed = rsvpSchema.safeParse({
    id: formString(formData, "id"),
    rsvp: formString(formData, "rsvp"),
  });

  if (!parsed.success) {
    returnTo(MEETINGS_PATH, "Invalid RSVP.", "error");
  }

  const { error } = await supabase
    .from("office_meeting_attendees")
    .update({ rsvp: parsed.data.rsvp })
    .eq("id", parsed.data.id);

  if (error) returnTo(MEETINGS_PATH, error.message, "error");

  revalidatePath(MEETINGS_PATH);
  returnTo(MEETINGS_PATH, "RSVP updated.", "success");
}

export async function createAsset(formData: FormData) {
  const { profile, supabase } = await requireOfficeAccess(ASSETS_PATH, true);
  const parsed = assetSchema.safeParse({
    name: formString(formData, "name"),
    category: formString(formData, "category") || "equipment",
    serial_number: formString(formData, "serial_number"),
    status: formString(formData, "status") || "in_stock",
    assigned_to: formString(formData, "assigned_to"),
    purchase_date: formString(formData, "purchase_date"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      ASSETS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid asset.",
      "error"
    );
  }

  const { error } = await supabase
    .from("office_assets")
    .insert({ ...parsed.data, created_by: profile.id });

  if (error) returnTo(ASSETS_PATH, error.message, "error");

  revalidatePath(ASSETS_PATH);
  returnTo(ASSETS_PATH, "Asset registered.", "success");
}

export async function updateAsset(formData: FormData) {
  const { supabase } = await requireOfficeAccess(ASSETS_PATH, true);
  const parsed = assetUpdateSchema.safeParse({
    id: formString(formData, "id"),
    name: formString(formData, "name"),
    category: formString(formData, "category") || "equipment",
    serial_number: formString(formData, "serial_number"),
    status: formString(formData, "status") || "in_stock",
    assigned_to: formString(formData, "assigned_to"),
    purchase_date: formString(formData, "purchase_date"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      ASSETS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid asset update.",
      "error"
    );
  }

  const { id, ...values } = parsed.data;
  const { error } = await supabase
    .from("office_assets")
    .update(values)
    .eq("id", id);

  if (error) returnTo(ASSETS_PATH, error.message, "error");

  revalidatePath(ASSETS_PATH);
  returnTo(ASSETS_PATH, "Asset updated.", "success");
}

export async function deleteAsset(formData: FormData) {
  const { supabase } = await requireOfficeAccess(ASSETS_PATH, true);
  const id = formString(formData, "id");
  if (!id) returnTo(ASSETS_PATH, "Missing asset id.", "error");

  const { error } = await supabase
    .from("office_assets")
    .delete()
    .eq("id", id);

  if (error) returnTo(ASSETS_PATH, error.message, "error");

  revalidatePath(ASSETS_PATH);
  returnTo(ASSETS_PATH, "Asset removed.", "success");
}
