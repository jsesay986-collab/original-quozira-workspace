import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { getMailboxEncryptionKeyStatus } from "@/lib/phase6/mailbox-crypto";
import { getStaffMailboxSummary } from "@/lib/phase6/staff-mailboxes";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ManualStaffEmailForm } from "./email-forms";

export const metadata = {
  title: "Email | Quozira Workspace",
};

export const instant = false;

export default async function StaffEmailPage() {
  await io();
  if (!isPhase6Enabled()) notFound();

  const profile = await requireStaffProfile();
  const encryptionKeyConfigured =
    getMailboxEncryptionKeyStatus().configured;
  const mailbox = await getStaffMailboxSummary(profile.id);
  const { data: attempts, error: attemptsError } = await createSupabaseAdminClient()
    .from("email_attempts")
    .select("id,recipient_email,subject,status,error_code,created_at")
    .eq("sender_profile_id", profile.id)
    .eq("template_type", "manual_staff_email")
    .order("created_at", { ascending: false })
    .limit(8);
  if (attemptsError) throw attemptsError;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Email"
        description="Send a manually composed email from the Zoho mailbox configured for your staff account."
      />

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Your sender mailbox</h2>
        {mailbox && encryptionKeyConfigured ? (
          <>
            <p className="text-sm leading-6 text-slate-700">
              Emails will be sent from <strong>{mailbox.sender_email}</strong>{" "}
              using {mailbox.smtp_host}:{mailbox.smtp_port}.
            </p>
            <ManualStaffEmailForm />
          </>
        ) : mailbox ? (
          <p className="text-sm leading-6 text-slate-700">
            Email sending is temporarily unavailable. Ask an administrator to
            check the server email configuration.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-slate-700">
              No Zoho mailbox is configured for this staff account. Ask an
              administrator to configure your mailbox before sending email.
            </p>
            {profile.role === "super_admin" || profile.role === "admin" ? (
              <Link
                className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800"
                href="/admin/staff"
              >
                Open staff profiles
              </Link>
            ) : null}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Email activity</h2>
        {attempts.length === 0 ? (
          <p className="text-sm text-slate-600">No manual emails sent yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {attempts.map((attempt) => (
              <li className="space-y-1 py-3 first:pt-0 last:pb-0" key={attempt.id}>
                <p className="break-words text-sm font-medium text-slate-900">
                  {attempt.subject}
                </p>
                <p className="break-all text-sm text-slate-700">
                  To: {attempt.recipient_email}
                </p>
                <p className="text-xs text-slate-600">
                  {attempt.status.replaceAll("_", " ")} ·{" "}
                  {new Date(attempt.created_at).toLocaleString()}
                  {attempt.error_code ? ` · ${attempt.error_code}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-sm leading-6 text-slate-600">
        Incoming messages are still read in Zoho Mail. Workspace currently
        supports manually sending email only; automatic ticket and work-request
        emails are not enabled.
      </p>
    </div>
  );
}
