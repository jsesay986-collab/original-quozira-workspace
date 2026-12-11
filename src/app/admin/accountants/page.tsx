import { AccountantInviteForm } from "./accountant-invite-form";
import { AccountantResendForm } from "./accountant-resend-form";
import { requireRole } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata = {
  title: "Accountants | Quozira Workspace",
};

export default async function AccountantsPage() {
  await requireRole(["super_admin"]);
  const supabase = await createSupabaseServerClient();
  const { data: accountants, error } = await supabase
    .from("profiles")
    .select("id, email, status")
    .eq("role", "accountant")
    .order("email", { ascending: true });

  if (error) {
    throw error;
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Super Administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Accountant access
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Accountants receive full finance access after accepting their link and
          completing MFA. Only a Super Administrator with AAL2 can prepare this
          invitation.
        </p>
      </header>

      <section className="max-w-2xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Invite an accountant</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Existing Auth accounts are reused safely. Invitations can be retried
          with the same email after a partial failure; the action does not
          create a second Workspace profile. Invited accountants also have a
          separate resend action that sends a fresh link without changing their
          profile, role, or status.
        </p>
        <div className="mt-5">
          <AccountantInviteForm />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Accountant profiles</h2>
        {accountants.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No accountant profiles have been provisioned.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
            {accountants.map((accountant) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
                key={accountant.id}
              >
                <span className="font-medium">{accountant.email}</span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                    {accountant.status}
                  </span>
                  {accountant.status === "invited" ? (
                    <AccountantResendForm profileId={accountant.id} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
