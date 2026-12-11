import { NextResponse } from "next/server";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import {
  invoiceStatementCsv,
  type InvoiceStatementRow,
} from "@/lib/finance/invoice-statement";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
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

  const invoices: InvoiceStatementRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("invoices")
      .select(
        "invoice_number, status, issue_date, due_date, currency, total, amount_paid, balance_due"
      )
      .eq("client_id", membership.client_id)
      .neq("status", "draft")
      .order("issue_date", { ascending: false })
      .range(offset, offset + 999);
    if (error) throw error;
    invoices.push(...data);
    if (data.length < 1000) break;
  }

  return new NextResponse(invoiceStatementCsv(invoices, false), {
    headers: {
      "cache-control": "no-store",
      "content-disposition": 'attachment; filename="quozira-invoice-statement.csv"',
      "content-type": "text/csv; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
