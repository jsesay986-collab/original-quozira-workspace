import "server-only";

import { excelSafeCsv } from "@/lib/csv";

export type InvoiceStatementRow = {
  invoice_number: string;
  status: string;
  issue_date: string;
  due_date: string;
  currency: string;
  total: number;
  amount_paid: number;
  balance_due: number;
  client_name?: string;
};

export function invoiceStatementCsv(
  invoices: InvoiceStatementRow[],
  includeClientName: boolean
) {
  const header = [
    ...(includeClientName ? ["Client"] : []),
    "Invoice",
    "Status",
    "Issued",
    "Due",
    "Currency",
    "Total",
    "Paid",
    "Balance due",
  ];
  return excelSafeCsv([
    header,
    ...invoices.map((invoice) => [
      ...(includeClientName ? [invoice.client_name ?? ""] : []),
      invoice.invoice_number,
      invoice.status,
      invoice.issue_date,
      invoice.due_date,
      invoice.currency,
      Number(invoice.total),
      Number(invoice.amount_paid),
      Number(invoice.balance_due),
    ]),
  ]);
}
