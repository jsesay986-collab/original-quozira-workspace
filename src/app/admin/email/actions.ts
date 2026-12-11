"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  isStaffRole,
  requireAdminProfile,
  requireRole,
} from "@/lib/auth/guards";
import { recordAuditEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import {
  encryptMailboxPassword,
  getMailboxEncryptionKeyStatus,
  MailboxDecryptionError,
} from "@/lib/phase6/mailbox-crypto";
import { getSmtpErrorCode } from "@/lib/phase6/email";
import {
  getStaffSmtpMailbox,
  sendStaffWorkspaceEmail,
  zohoSmtpHosts,
} from "@/lib/phase6/staff-mailboxes";

export type StaffEmailActionState = {
  message?: string;
  success?: boolean;
};

const mailboxSchema = z.object({
  profileId: z.uuid(),
  smtpHost: z.enum(zohoSmtpHosts),
  smtpPort: z.enum(["465", "587"]).transform(Number),
  mailboxEmail: z.email().transform((email) => email.toLowerCase()),
  password: z.string().max(512),
});

export async function saveStaffEmailMailbox(
  _previousState: StaffEmailActionState,
  formData: FormData
): Promise<StaffEmailActionState> {
  if (!isPhase6Enabled()) {
    return { message: "Staff email is not enabled in this environment." };
  }

  const actor = await requireAdminProfile();
  const parsed = mailboxSchema.safeParse({
    profileId: formData.get("profileId"),
    smtpHost: formData.get("smtpHost"),
    smtpPort: formData.get("smtpPort"),
    mailboxEmail: formData.get("mailboxEmail"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      message: "Check the Zoho server, port, mailbox email and password.",
    };
  }

  const { profileId, smtpHost, smtpPort, mailboxEmail, password } = parsed.data;

  const keyStatus = getMailboxEncryptionKeyStatus();
  if (!keyStatus.configured) {
    return { message: keyStatus.message };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: target, error: targetError } = await adminClient
    .from("profiles")
    .select("role,status")
    .eq("id", profileId)
    .maybeSingle();
  if (targetError) throw targetError;
  if (
    !target ||
    !isStaffRole(target.role) ||
    target.status === "suspended"
  ) {
    return { message: "Choose an active or invited staff profile." };
  }

  const { data: existing, error: existingError } = await adminClient
    .from("staff_email_mailboxes")
    .select(
      "smtp_username,sender_email,password_ciphertext,password_nonce,password_auth_tag"
    )
    .eq("profile_id", profileId)
    .maybeSingle();
  if (existingError) throw existingError;

  const passwordChanged = password.length > 0;
  if (
    !passwordChanged &&
    (!existing ||
      existing.smtp_username !== mailboxEmail ||
      existing.sender_email !== mailboxEmail)
  ) {
    return {
      message:
        "Enter the mailbox app password when setting up a mailbox or changing its address.",
    };
  }

  const encryptedResult = passwordChanged
    ? encryptMailboxPassword(password)
    : existing
      ? {
        ciphertext: existing.password_ciphertext,
        nonce: existing.password_nonce,
        authTag: existing.password_auth_tag,
      }
      : null;
  if (!encryptedResult) {
    return {
      message: "Enter the mailbox app password to configure this mailbox.",
    };
  }
  const encrypted = encryptedResult;
  const sessionClient = await createSupabaseServerClient();
  const { error: saveError } = await adminClient
    .from("staff_email_mailboxes")
    .upsert(
      {
        profile_id: profileId,
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_username: mailboxEmail,
        sender_email: mailboxEmail,
        password_ciphertext: encrypted.ciphertext,
        password_nonce: encrypted.nonce,
        password_auth_tag: encrypted.authTag,
        configured_by: actor.id,
      },
      { onConflict: "profile_id" }
    );
  if (saveError) throw saveError;

  await recordAuditEvent(
    sessionClient,
    {
      actor_id: actor.id,
      action: "email.staff_mailbox_configured",
      entity_type: "staff_email_mailbox",
      entity_id: profileId,
      new_data: {
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        sender_email: mailboxEmail,
      },
    },
    adminClient
  );
  revalidatePath(`/admin/staff/${profileId}`);
  return { message: "Staff mailbox saved.", success: true };
}

const composeSchema = z.object({
  recipientEmail: z.email().transform((email) => email.toLowerCase()),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((value) => !/[\r\n]/.test(value)),
  body: z.string().trim().min(1).max(10_000),
});

export async function sendManualStaffEmail(
  _previousState: StaffEmailActionState,
  formData: FormData
): Promise<StaffEmailActionState> {
  if (!isPhase6Enabled()) {
    return { message: "Staff email is not enabled in this environment." };
  }

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const parsed = composeSchema.safeParse({
    recipientEmail: formData.get("recipientEmail"),
    subject: formData.get("subject"),
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return {
      message:
        "Enter a valid recipient, a subject up to 200 characters, and a message up to 10,000 characters.",
    };
  }

  const keyStatus = getMailboxEncryptionKeyStatus();
  if (!keyStatus.configured) {
    return { message: keyStatus.message };
  }

  let mailbox;
  try {
    mailbox = await getStaffSmtpMailbox(actor.id);
  } catch (error) {
    if (error instanceof MailboxDecryptionError) {
      return {
        message:
          "This mailbox password cannot be decrypted. Ask an administrator to reconfigure this mailbox.",
      };
    }
    throw error;
  }
  if (!mailbox) {
    return {
      message:
        "No email mailbox is configured for your staff account. Ask an administrator to set it up.",
    };
  }

  const adminClient = createSupabaseAdminClient();
  const sessionClient = await createSupabaseServerClient();
  const { count, error: rateLimitError } = await adminClient
    .from("email_attempts")
    .select("id", { count: "exact", head: true })
    .eq("sender_profile_id", actor.id)
    .eq("template_type", "manual_staff_email")
    .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
  if (rateLimitError) throw rateLimitError;
  if ((count ?? 0) >= 20) {
    return {
      message:
        "The hourly email limit has been reached. Try again later or contact an administrator.",
    };
  }

  const { data: attempt, error: insertError } = await adminClient
    .from("email_attempts")
    .insert({
      sender_profile_id: actor.id,
      recipient_email: parsed.data.recipientEmail,
      template_type: "manual_staff_email",
      subject: parsed.data.subject,
      status: "queued",
      provider: "smtp",
      attempt_count: 1,
      error_code: null,
      completed_at: null,
    })
    .select("id")
    .single();
  if (insertError) throw insertError;

  try {
    await sendStaffWorkspaceEmail(
      mailbox,
      parsed.data.recipientEmail,
      parsed.data.subject,
      parsed.data.body
    );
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
        `Email delivery failed (${errorCode}), and the attempt record could not be updated: ${updateError.message}`
      );
    }

    await recordAuditEvent(
      sessionClient,
      {
        actor_id: actor.id,
        action: "email.staff_email_failed",
        entity_type: "email_attempt",
        entity_id: attempt.id,
        new_data: {
          recipient_email: parsed.data.recipientEmail,
          subject: parsed.data.subject,
          error_code: errorCode,
        },
      },
      adminClient
    );
    revalidatePath("/admin/email");
    return {
      message: `Email delivery failed. Error code ${errorCode} was recorded.`,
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
      `The email was sent, but its delivery record could not be updated: ${updateError.message}`
    );
  }

  await recordAuditEvent(
    sessionClient,
    {
      actor_id: actor.id,
      action: "email.staff_email_sent",
      entity_type: "email_attempt",
      entity_id: attempt.id,
      new_data: {
        recipient_email: parsed.data.recipientEmail,
        subject: parsed.data.subject,
        sender_email: mailbox.senderEmail,
      },
    },
    adminClient
  );
  revalidatePath("/admin/email");
  return {
    message: `Email sent to ${parsed.data.recipientEmail}. Check with the recipient if it does not arrive.`,
    success: true,
  };
}
