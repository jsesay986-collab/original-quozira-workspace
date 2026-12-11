import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireAdminProfile } from "@/lib/auth/guards";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { getMailboxEncryptionKeyStatus } from "@/lib/phase6/mailbox-crypto";
import { getStaffMailboxSummary } from "@/lib/phase6/staff-mailboxes";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { ProfileAvatar } from "@/components/profile-avatar";
import { StaffMailboxForm } from "@/app/admin/email/email-forms";
import {
  OffboardStaffForm,
  ResendStaffInvitationForm,
  SetStaffPositionForm,
  StaffContactVisibilityForm,
} from "../staff-forms";

export const metadata = {
  title: "Staff profile | Quozira Workspace",
};

export const instant = false;

export default async function StaffProfilePage({
  params,
}: {
  params: Promise<{ profileId: string }>;
}) {
  await io();
  const actor = await requireAdminProfile();
  const { profileId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profileId)) {
    notFound();
  }
  if (!areProfileFeaturesEnabled()) {
    return (
      <Card>
        <p className="text-sm text-slate-700">
          Profile management is disabled until the reviewed migrations are enabled.
        </p>
      </Card>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "id,email,full_name,phone,bio,timezone,avatar_path,role,status,job_title,client_email_visible,client_phone_visible"
    )
    .eq("id", profileId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) notFound();

  const phase6Enabled = isPhase6Enabled();
  const mailbox = phase6Enabled
    ? await getStaffMailboxSummary(profile.id)
    : null;
  const encryptionKeyConfigured = phase6Enabled
    ? getMailboxEncryptionKeyStatus().configured
    : false;

  let affectedClientCount = 0;
  let affectedClientNames: string[] = [];
  if (profile.role !== "super_admin" && profile.role !== "client") {
    const { data: assignments, error: assignmentsError } = await supabase
      .from("staff_assignments")
      .select("client_id")
      .eq("employee_id", profile.id);
    if (assignmentsError) throw assignmentsError;

    const clientIds = Array.from(
      new Set((assignments ?? []).map((assignment) => assignment.client_id))
    );
    affectedClientCount = clientIds.length;
    if (clientIds.length > 0) {
      const { data: clients, error: clientsError } = await supabase
        .from("clients")
        .select("id,company_name")
        .in("id", clientIds);
      if (clientsError) throw clientsError;
      affectedClientNames = (clients ?? []).map((client) => client.company_name);
    }
  }

  const canShowClientContactSettings = [
    "super_admin",
    "admin",
    "manager",
    "employee",
  ].includes(profile.role);
  const isPendingStaff =
    profile.status === "invited" && profile.role !== "client";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--brand-blue)] underline"
        href="/admin/staff"
      >
        Back to staff
      </Link>
      <PageHeader
        eyebrow="Administration"
        title={profile.full_name || profile.email}
        description="Profile details are visible only to administrators and staff authorized for the person's client company."
      />

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <ProfileAvatar
            avatarPath={profile.avatar_path}
            name={profile.full_name}
            profileId={profile.id}
            size={72}
          />
          <div className="min-w-0">
            <p className="break-all font-semibold text-slate-950">{profile.email}</p>
            <p className="mt-1 text-sm capitalize text-slate-600">
              {profile.role.replaceAll("_", " ")}
            </p>
            <StatusBadge status={profile.status} />
          </div>
        </div>
        <dl className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <Detail label="Phone" value={profile.phone} />
          <Detail label="Time zone" value={profile.timezone} />
          <Detail label="Short bio" value={profile.bio} />
        </dl>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Position</h2>
        {actor.id === profile.id ? (
          <p className="text-sm leading-6 text-slate-600">
            You cannot change your own position. Ask a different AAL2 administrator to set it.
          </p>
        ) : (
          <SetStaffPositionForm
            position={profile.job_title}
            profileId={profile.id}
          />
        )}
      </Card>

      {phase6Enabled && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Staff email mailbox</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Configure this staff member’s Zoho mailbox for manually composed
              Workspace email. Use a Zoho app password; it is encrypted before
              storage and never shown again.
            </p>
          </div>
          <StaffMailboxForm
            encryptionKeyConfigured={encryptionKeyConfigured}
            mailbox={mailbox}
            profileEmail={profile.email}
            profileId={profile.id}
          />
        </Card>
      )}

      {canShowClientContactSettings && (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Client contact visibility</h2>
          <StaffContactVisibilityForm
            emailVisible={profile.client_email_visible}
            phoneVisible={profile.client_phone_visible}
            profileId={profile.id}
          />
        </Card>
      )}

      {actor.role === "super_admin" && isPendingStaff && (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Invitation</h2>
          <ResendStaffInvitationForm profileId={profile.id} />
        </Card>
      )}

      {actor.role === "super_admin" &&
        profile.role !== "super_admin" &&
        profile.status !== "suspended" && (
          <Card className="space-y-4 border-red-200">
            <h2 className="text-lg font-semibold text-red-950">Offboard staff</h2>
            {affectedClientNames.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  Affected client companies
                </p>
                <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {affectedClientNames.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No client assignments are currently recorded.
              </p>
            )}
            <OffboardStaffForm
              affectedClientCount={affectedClientCount}
              profileId={profile.id}
            />
          </Card>
        )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-slate-900">
        {value || "Not provided"}
      </dd>
    </div>
  );
}
