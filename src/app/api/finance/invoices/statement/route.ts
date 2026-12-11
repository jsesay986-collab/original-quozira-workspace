import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance/access";
import { recordAuditEvent } from "@/lib/auth/audit";
import {
  invoiceStatementCsv,
  type InvoiceStatementRow,
} from "@/lib/finance/invoice-statement";

export async function GET() {
  const { profile, supabase } = await requireFinanceAccess("full");
  const invoices: InvoiceStatementRow[] = [];

  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("invoices")
      .select(
        "invoice_number, client_id, status, issue_date, due_date, currency, total, amount_paid, balance_due"
      )
      .order("issue_date", { ascending: false })
      .range(offset, offset + 999);
    if (error) throw error;

    const clientIds = [...new Set(data.map((invoice) => invoice.client_id))];
    const clientsResult =
      clientIds.length > 0
        ? await supabase
            .from("clients")
            .select("id, company_name")
            .in("id", clientIds)
        : null;
    if (clientsResult?.error) throw clientsResult.error;
    const clientNames = new Map(
      (clientsResult?.data ?? []).map((client) => [
        client.id,
        client.company_name,
      ])
    );

    invoices.push(
      ...data.map((invoice) => ({
        ...invoice,
        client_name: clientNames.get(invoice.client_id) ?? "Client unavailable",
      }))
    );
    if (data.length < 1000) break;
  }

  await recordAuditEvent(supabase, {
    actor_id: profile.id,
    action: "finance.invoice_statement_exported",
    entity_type: "finance_export",
    new_data: {
      record_type: "invoice_statement",
      record_count: invoices.length,
    },
  });

  return new NextResponse(invoiceStatementCsv(invoices, true), {
    headers: {
      "cache-control": "no-store",
      "content-disposition": 'attachment; filename="quozira-invoice-statement.csv"',
      "content-type": "text/csv; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
