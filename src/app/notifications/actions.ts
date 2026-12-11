"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireActiveProfile } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getEmailConfigurationStatus,
  getSmtpErrorCode,
  sendWorkspaceTestEmail,
} from "@/lib/phase6/email";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { recordAuditEvent } from "@/lib/auth/audit";

export type NotificationActionState = {
  message?: string;
  success?: boolean;
};

const preferencesSchema = z.object({
  inAppEnabled: z.enum(["on", "off"]),
  emailEnabled: z.enum(["on", "off"]),
  ticketUpdates: z.enum(["on", "off"]),
  workRequestUpdates: z.enum(["on", "off"]),
  chatMessages: z.enum(["on", "off"]),
  billingUpdates: z.enum(["on", "off"]),
  documentUpdates: z.enum(["on", "off"]),
});

export async function markNotificationRead(
  _previousState: NotificationActionState,
  formData: FormData
): Promise<NotificationActionState> {
  if (!isPhase6Enabled()) {
    return { message: "Notifications are not enabled in this environment." };
  }
  const profile = await requireActiveProfile();
  const notificationId = z.uuid().safeParse(formData.get("notificationId"));
  if (!notificationId.success) {
    return { message: "The notification could not be identified." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId.data)
    .eq("recipient_id", profile.id)
    .is("read_at", null);

  if (error) throw error;
  revalidatePath("/notifications");
  revalidatePath("/admin");
  revalidatePath("/portal");
  return { message: "Notification marked as read.", success: true };
}

export async function markAllNotificationsRead(): Promise<NotificationActionState> {
  if (!isPhase6Enabled()) {
    return { message: "Notifications are not enabled in this environment." };
  }
  const profile = await requireActiveProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", profile.id)
    .is("read_at", null);

  if (error) throw error;
  revalidatePath("/notifications");
  revalidatePath("/admin");
  revalidatePath("/portal");
  return { message: "All notifications marked as read.", success: true };
}

export async function saveNotificationPreferences(
  _previousState: NotificationActionState,
  formData: FormData
): Promise<NotificationActionState> {
  if (!isPhase6Enabled()) {
    return { message: "Notifications are not enabled in this environment." };
  }
  const profile = await requireActiveProfile();
  const parsed = preferencesSchema.safeParse({
    inAppEnabled: formData.get("inAppEnabled") === "on" ? "on" : "off",
    emailEnabled: formData.get("emailEnabled") === "on" ? "on" : "off",
    ticketUpdates: formData.get("ticketUpdates") === "on" ? "on" : "off",
    workRequestUpdates:
      formData.get("workRequestUpdates") === "on" ? "on" : "off",
    chatMessages: formData.get("chatMessages") === "on" ? "on" : "off",
    billingUpdates:
      isStaffWorkTrackingEnabled() &&
      formData.get("billingUpdates") === "on"
        ? "on"
        : "off",
    documentUpdates:
      isPhase8Enabled() && formData.get("documentUpdates") === "on"
        ? "on"
        : "off",
  });

  if (!parsed.success) {
    return { message: "Check the notification preferences and try again." };
  }

  const supabase = await createSupabaseServerClient();
  const preferences = {
    recipient_id: profile.id,
    in_app_enabled: parsed.data.inAppEnabled === "on",
    email_enabled: parsed.data.emailEnabled === "on",
    ticket_updates: parsed.data.ticketUpdates === "on",
    work_request_updates: parsed.data.workRequestUpdates === "on",
    chat_messages: parsed.data.chatMessages === "on",
    ...(isStaffWorkTrackingEnabled()
      ? { billing_updates: parsed.data.billingUpdates === "on" }
      : {}),
    ...(isPhase8Enabled()
      ? { document_updates: parsed.data.documentUpdates === "on" }
      : {}),
  };
  const { error } = await supabase
    .from("notification_preferences")
    .upsert(preferences, { onConflict: "recipient_id" });

  if (error) throw error;
  revalidatePath("/notifications");
  return { message: "Notification preferences saved.", success: true };
}

export async function requestTestEmail(
  _previousState: NotificationActionState,
  formData: FormData
): Promise<NotificationActionState> {
  if (!isPhase6Enabled()) {
    return { message: "Notifications are not enabled in this environment." };
  }
  const profile = await requireActiveProfile();
  if (profile.role !== "super_admin" && profile.role !== "admin") {
    return { message: "Only administrators can request a test email." };
  }

  const recipientEmail = z
    .email()
    .transform((email) => email.toLowerCase())
    .safeParse(formData.get("recipientEmail"));
  if (!recipientEmail.success) {
    return { message: "Enter a valid test-email address." };
  }

  const status = getEmailConfigurationStatus();
  const adminClient = createSupabaseAdminClient();
  const sessionClient = await createSupabaseServerClient();
  const now = new Date().toISOString();
  const { count, error: rateLimitError } = await adminClient
    .from("email_attempts")
    .select("id", { count: "exact", head: true })
    .eq("recipient_email", recipientEmail.data)
    .eq("template_type", "test_email")
    .gte("created_at", new Date(Date.now() - 15 * 60 * 1000).toISOString());

  if (rateLimitError) throw rateLimitError;
  if ((count ?? 0) >= 3) {
    return {
      message:
        "A test email was already requested three times for this address in the last 15 minutes. Wait before trying again.",
    };
  }

  const { data: attempt, error: insertError } = await adminClient
    .from("email_attempts")
    .insert({
      recipient_email: recipientEmail.data,
      template_type: "test_email",
      subject: "Quozira Workspace test email",
      status: status.configured ? "queued" : "not_configured",
      provider: status.provider,
      attempt_count: 1,
      error_code: status.configured ? null : "EMAIL_NOT_CONFIGURED",
      completed_at: status.configured ? null : now,
    })
    .select("id")
    .single();

  if (insertError) throw insertError;

  if (!status.configured) {
    await recordAuditEvent(
      sessionClient,
      {
        actor_id: profile.id,
        action: "email.test_not_configured",
        entity_type: "email_attempt",
        entity_id: attempt.id,
        new_data: { recipient_email: recipientEmail.data },
      },
      adminClient
    );
    revalidatePath("/notifications");
    return {
      message:
        "Email is not configured. The attempt was logged; no email was sent.",
    };
  }

  try {
    await sendWorkspaceTestEmail(recipientEmail.data);
  } catch (sendError) {
    const errorCode = getSmtpErrorCode(sendError);
    const { error: updateError } = await adminClient
      .from("email_attempts")
      .update({
        status: "failed",
        error_code: errorCode,
        completed_at: new Date().toISOString(),
      })
      .eq("id", attempt.id);

    if (updateError) {
      throw new Error(
        `SMTP delivery failed (${errorCode}), and the attempt record could not be updated: ${updateError.message}`
      );
    }

    await recordAuditEvent(
      sessionClient,
      {
        actor_id: profile.id,
        action: "email.test_failed",
        entity_type: "email_attempt",
        entity_id: attempt.id,
        new_data: {
          recipient_email: recipientEmail.data,
          error_code: errorCode,
        },
      },
      adminClient
    );
    revalidatePath("/notifications");
    return {
      message: `Email delivery failed. Error code ${errorCode} was logged; no success was recorded.`,
    };
  }

  const { error: updateError } = await adminClient
    .from("email_attempts")
    .update({
      status: "sent",
      error_code: null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", attempt.id);

  if (updateError) {
    throw new Error(
      `The test email was sent, but its delivery record could not be updated: ${updateError.message}`
    );
  }

  await recordAuditEvent(
    sessionClient,
    {
      actor_id: profile.id,
      action: "email.test_sent",
      entity_type: "email_attempt",
      entity_id: attempt.id,
      new_data: { recipient_email: recipientEmail.data },
    },
    adminClient
  );
  revalidatePath("/notifications");
  return {
    message: `Test email sent to ${recipientEmail.data}. Check that mailbox and its spam folder.`,
    success: true,
  };
}
