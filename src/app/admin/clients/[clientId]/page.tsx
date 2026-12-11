import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireStaffProfile } from "@/lib/auth/guards";
import {
  getClientCompanyById,
  getClientStaffDetails,
} from "@/lib/clients/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClientCompanyForm } from "../client-company-form";
import { ClientUserActions } from "../client-user-actions";
import { ClientUserInviteForm } from "../client-user-invite-form";
import type { ClientCompanyStatus } from "@/lib/supabase/database.types";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { AssignedClientUserProfiles } from "./assigned-client-user-profiles";
import { ClientOnboardingChecklist } from "./client-onboarding-checklist";

export const instant = false;

export const metadata = {
  title: "Client company | Quozira Workspace",
};

export default function ClientCompanyPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading company...</p>}>
      <ClientCompanyContent params={params} />
    </Suspense>
  );
}

async function ClientCompanyContent({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const actor = await requireStaffProfile();
  const supabase = await createSupabaseServerClient();
  const [company, details] = await Promise.all([
    getClientCompanyById(supabase, clientId),
    getClientStaffDetails(supabase, clientId),
  ]);

  if (!company || !details) {
    notFound();
  }

  const canManage = actor.role === "super_admin" || actor.role === "admin";
  const canInvite = actor.role === "super_admin";
  const linkedUsers = canManage
    ? await getLinkedUsers(supabase, company.id)
    : [];
  const showAssignedClientUsers =
    areProfileFeaturesEnabled() &&
    actor.role !== "super_admin" &&
    actor.role !== "admin";

  return (
    <div className="space-y-7">
      <header className="space-y-2">
        <Link
          className="text-sm font-medium text-zinc-700 underline underline-offset-4"
          href="/admin/clients"
        >
          Back to clients
        </Link>
        <p className="pt-3 text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Client company
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {company.company_name}
        </h1>
        <p className="text-sm text-zinc-600">
          Company status: <span className="font-medium">{formatStatus(details.status)}</span>
        </p>
      </header>

      <section className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Company details</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Account manager assignment will be available in a later phase.
          </p>
        </div>
        {canManage ? (
          <ClientCompanyForm
            company={{
              ...company,
              status: details.status,
            }}
          />
        ) : (
          <dl className="grid gap-4 rounded-2xl border border-zinc-200 bg-white p-5 sm:grid-cols-2">
            <Detail label="Legal name" value={company.legal_name} />
            <Detail label="Billing email" value={company.billing_email} />
            <Detail label="Billing address" value={company.billing_address} />
            <Detail label="Country" value={company.country} />
            <Detail label="Industry" value={company.industry} />
            <Detail
              label="Account manager"
              value={details.account_manager_id ? "Assigned" : "Not assigned"}
            />
          </dl>
        )}
      </section>

      {canManage && (
        <ClientOnboardingChecklist clientId={company.id} />
      )}

      {canManage && (
        <>
          {canInvite ? (
          <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">Invite a client user</h2>
              <p className="text-sm leading-6 text-zinc-600">
                A Super Administrator with MFA verification can invite a named client user with the fixed client role.
              </p>
            </div>
            <ClientUserInviteForm clientId={company.id} />
          </section>
          ) : (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
              Client invitations and role assignment require a Super Administrator with MFA verification.
            </p>
          )}

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Client users</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Users listed here belong to this company only.
              </p>
            </div>
            {linkedUsers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-5 py-10 text-center text-sm text-zinc-600">
                No client users have been invited yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {linkedUsers.map((user) => (
                  <li
                    className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-start sm:justify-between"
                    key={user.id}
                  >
                    <div className="space-y-1">
                      <p className="font-medium text-zinc-950">
                        {user.full_name || user.email}
                      </p>
                      {user.full_name && (
                        <p className="text-sm text-zinc-600">{user.email}</p>
                      )}
                      {showAssignedClientUsers && (
                        <AssignedClientUserProfiles clientId={company.id} />
                      )}
                      <p className="text-sm text-zinc-600">
                        Role: client · Account: {formatProfileStatus(user.status)}
                      </p>
                    </div>
                    <ClientUserActions
                      clientId={company.id}
                      userId={user.id}
                      status={user.status}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

async function getLinkedUsers(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  clientId: string
) {
  const { data: memberships, error: membershipError } = await supabase
    .from("client_users")
    .select("id, user_id, is_primary_contact")
    .eq("client_id", clientId)
    .order("created_at", { ascending: true });

  if (membershipError) {
    throw membershipError;
  }

  if (memberships.length === 0) {
    return [];
  }

  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, full_name, status, role")
    .in(
      "id",
      memberships.map((membership) => membership.user_id)
    );

  if (profileError) {
    throw profileError;
  }

  const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));

  return memberships.map((membership) => {
    const profile = profilesById.get(membership.user_id);

    if (!profile || profile.role !== "client") {
      throw new Error(
        "A client membership has no matching client profile. Review the audit log."
      );
    }

    return {
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      status: profile.status,
    };
  });
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-zinc-900">
        {value || "Not provided"}
      </dd>
    </div>
  );
}

function formatStatus(status: ClientCompanyStatus) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatProfileStatus(status: "invited" | "active" | "suspended") {
  return status.charAt(0).toUpperCase() + status.slice(1);
}
