import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClientProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PortalProfileForm } from "./portal-profile-form";
import { Card, PageHeader } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Account | Quozira Workspace",
};

export default function ClientAccountPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading account...</p>}>
      <ClientAccountContent />
    </Suspense>
  );
}

async function ClientAccountContent() {
  const profile = await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const [{ data: account, error: accountError }, { data: membership, error: membershipError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("email, full_name, phone")
        .eq("id", profile.id)
        .maybeSingle(),
      supabase
        .from("client_users")
        .select("client_id")
        .eq("user_id", profile.id)
        .maybeSingle(),
    ]);

  if (accountError) {
    throw accountError;
  }

  if (membershipError) {
    throw membershipError;
  }

  if (!account || !membership) {
    notFound();
  }

  const { data: company, error: companyError } = await supabase
    .from("clients")
    .select("company_name, legal_name, billing_email, billing_address, country, industry")
    .eq("id", membership.client_id)
    .maybeSingle();

  if (companyError) {
    throw companyError;
  }

  if (!company) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <div>
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--brand-blue)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
          href="/portal"
        >
          Back to overview
        </Link>
        <div className="pt-3">
          <PageHeader
            eyebrow="Client Portal"
            title="Your account"
            description="Personal details belong to your sign-in. Company details are read-only here and can be updated by Quozira staff."
          />
        </div>
      </div>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Contact details</h2>
        <PortalProfileForm
          initialValues={{
            fullName: account.full_name ?? "",
            phone: account.phone ?? "",
          }}
        />
        <dl className="border-t border-zinc-200 pt-4">
          <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Sign-in email
          </dt>
          <dd className="mt-1 break-words text-sm text-zinc-900">
            {account.email}
          </dd>
        </dl>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">{company.company_name}</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Legal name" value={company.legal_name} />
          <Detail label="Billing email" value={company.billing_email} />
          <Detail label="Billing address" value={company.billing_address} />
          <Detail label="Country" value={company.country} />
          <Detail label="Industry" value={company.industry} />
        </dl>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Account security</h2>
        <p className="text-sm leading-6 text-zinc-600">
          You may optionally add a time-based authenticator. Once enabled,
          Workspace will ask for its code at every sign-in.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            className="inline-flex min-h-11 items-center rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
            href="/mfa/setup"
          >
            Set up or verify authenticator
          </Link>
          <Link
            className="inline-flex min-h-11 items-center rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
            href="/forgot-password"
          >
            Reset password
          </Link>
        </div>
      </Card>
    </div>
  );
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
