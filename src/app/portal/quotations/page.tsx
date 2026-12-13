import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const instant = false;

export default async function PortalQuotationsPage() {
  await io();
  if (!isPhase7Enabled()) notFound();

  const profile = await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("client_id")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (membershipError) throw membershipError;
  if (!membership) notFound();

  const { data: quotations, error } = await supabase
    .from("quotations")
    .select("id, quotation_number, status, issue_date, expiry_date, currency, subtotal, tax_total, total")
    .eq("client_id", membership.client_id)
    .neq("status", "draft")
    .order("issue_date", { ascending: false });

  if (error) throw error;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Billing"
        title="Quotations"
        description="View quotations issued to your company."
      />
      {(quotations ?? []).length === 0 ? (
        <EmptyState
          title="No quotations"
          description="Quotations issued to your company will appear here."
        />
      ) : (
        <section className="space-y-4">
          {quotations.map((quotation) => (
            <Card className="space-y-5 p-5" key={quotation.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{quotation.quotation_number}</h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    Issued {quotation.issue_date} · Expires {quotation.expiry_date}
                  </p>
                </div>
                <StatusBadge status={quotation.status} />
              </div>
              <dl className="grid gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-zinc-500">Subtotal</dt>
                  <dd className="mt-1 font-semibold">
                    {quotation.currency} {Number(quotation.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-zinc-500">Tax</dt>
                  <dd className="mt-1 font-semibold">
                    {quotation.currency} {Number(quotation.tax_total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-zinc-500">Total</dt>
                  <dd className="mt-1 font-semibold">
                    {quotation.currency} {Number(quotation.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-3 text-sm">
                {[
                  ["en", "English"],
                  ["fr", "Français"],
                  ["es", "Español"],
                  ["pt", "Português"],
                ].map(([lang, label]) => (
                  <Link
                    className="text-blue-800 underline"
                    href={`/finance/documents/quotation/${quotation.id}/print?format=pdf&lang=${lang}`}
                    key={lang}
                  >
                    {label} PDF
                  </Link>
                ))}
              </div>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
