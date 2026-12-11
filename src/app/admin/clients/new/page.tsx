import Link from "next/link";
import { Suspense } from "react";
import { requireAdminProfile } from "@/lib/auth/guards";
import { ClientCompanyForm } from "../client-company-form";

export const instant = false;

export const metadata = {
  title: "Add client company | Quozira Workspace",
};

export default function NewClientCompanyPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Checking access...</p>}>
      <NewClientCompanyContent />
    </Suspense>
  );
}

async function NewClientCompanyContent() {
  await requireAdminProfile();

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header className="space-y-2">
        <Link
          className="text-sm font-medium text-zinc-700 underline underline-offset-4"
          href="/admin/clients"
        >
          Back to clients
        </Link>
        <p className="pt-3 text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Administration
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Add a client company
        </h1>
        <p className="text-sm leading-6 text-zinc-600">
          Company status is staff-only. Account manager assignment will be
          introduced in a later phase.
        </p>
      </header>
      <ClientCompanyForm />
    </div>
  );
}
