import "server-only";

import nodemailer from "nodemailer";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { decryptMailboxPassword } from "./mailbox-crypto";

export const zohoSmtpHosts = ["smtp.zoho.eu", "smtppro.zoho.eu"] as const;
export type ZohoSmtpHost = (typeof zohoSmtpHosts)[number];

type MailboxRow =
  Database["public"]["Tables"]["staff_email_mailboxes"]["Row"];

function isZohoSmtpHost(host: string): host is ZohoSmtpHost {
  return zohoSmtpHosts.some((supportedHost) => supportedHost === host);
}

export type StaffMailboxSummary = Pick<
  MailboxRow,
  "smtp_host" | "smtp_port" | "smtp_username" | "sender_email" | "updated_at"
>;

export type StaffSmtpMailbox = {
  host: ZohoSmtpHost;
  port: 465 | 587;
  username: string;
  senderEmail: string;
  password: string;
};

export async function getStaffMailboxSummary(
  profileId: string
): Promise<StaffMailboxSummary | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("staff_email_mailboxes")
    .select("smtp_host,smtp_port,smtp_username,sender_email,updated_at")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getStaffSmtpMailbox(
  profileId: string
): Promise<StaffSmtpMailbox | null> {
  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("staff_email_mailboxes")
    .select(
      "smtp_host,smtp_port,smtp_username,sender_email,password_ciphertext,password_nonce,password_auth_tag"
    )
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  if (
    !isZohoSmtpHost(data.smtp_host) ||
    (data.smtp_port !== 465 && data.smtp_port !== 587)
  ) {
    throw new Error("The stored staff SMTP configuration is invalid.");
  }

  return {
    host: data.smtp_host,
    port: data.smtp_port,
    username: data.smtp_username,
    senderEmail: data.sender_email,
    password: decryptMailboxPassword({
      ciphertext: data.password_ciphertext,
      nonce: data.password_nonce,
      authTag: data.password_auth_tag,
    }),
  };
}

export async function sendStaffWorkspaceEmail(
  mailbox: StaffSmtpMailbox,
  recipient: string,
  subject: string,
  text: string
) {
  const transporter = nodemailer.createTransport({
    host: mailbox.host,
    port: mailbox.port,
    secure: mailbox.port === 465,
    auth: { user: mailbox.username, pass: mailbox.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    tls: { minVersion: "TLSv1.2" },
  });

  await transporter.sendMail({
    from: mailbox.senderEmail,
    to: recipient,
    subject,
    text,
  });
}
