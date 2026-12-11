import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isPhase7Enabled } from "@/lib/phase7/availability";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ kind: string; documentId: string }> }
) {
  if (!isPhase7Enabled()) {
    return NextResponse.json(
      { message: "Phase 7 documents are not enabled." },
      { status: 404 }
    );
  }
  const { kind, documentId } = await params;
  if (kind !== "quotation" && kind !== "invoice") {
    return NextResponse.json({ message: "Document not found." }, { status: 404 });
  }
  const documentIdResult = z.uuid().safeParse(documentId);
  if (!documentIdResult.success) {
    return NextResponse.json({ message: "Document not found." }, { status: 404 });
  }

  const { supabase } = await requireFinanceAccess("view");
  if (kind === "quotation") {
    const { data: document, error } = await supabase
      .from("quotations")
      .select("id, quotation_number, client_id, issue_date, expiry_date, status, subtotal, tax_total, total, notes")
      .eq("id", documentIdResult.data)
      .maybeSingle();
    if (error) throw error;
    if (!document) return NextResponse.json({ message: "Document not found." }, { status: 404 });
    const [clientResult, itemsResult] = await Promise.all([
      supabase.from("clients").select("company_name").eq("id", document.client_id).maybeSingle(),
      supabase.from("quotation_items").select("description, quantity, unit_price, line_total").eq("quotation_id", document.id).order("sort_order"),
    ]);
    if (clientResult.error) throw clientResult.error;
    if (itemsResult.error) throw itemsResult.error;
    const rows = itemsResult.data.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(item.unit_price)}</td><td>${escapeHtml(item.line_total)}</td></tr>`).join("");
    const html = documentHtml("Quotation", document.quotation_number, clientResult.data?.company_name ?? "", document.issue_date, document.expiry_date, document.subtotal, document.tax_total, document.total, document.notes, rows);
    return new NextResponse(html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }

  const { data: document, error } = await supabase
    .from("invoices")
    .select("id, invoice_number, client_id, issue_date, due_date, status, subtotal, tax_total, total, amount_paid, balance_due, notes")
    .eq("id", documentIdResult.data)
    .maybeSingle();
  if (error) throw error;
  if (!document) return NextResponse.json({ message: "Document not found." }, { status: 404 });
  const [clientResult, itemsResult] = await Promise.all([
    supabase.from("clients").select("company_name").eq("id", document.client_id).maybeSingle(),
    supabase.from("invoice_items").select("description, quantity, unit_price, line_total").eq("invoice_id", document.id).order("sort_order"),
  ]);
  if (clientResult.error) throw clientResult.error;
  if (itemsResult.error) throw itemsResult.error;
  const rows = itemsResult.data.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(item.unit_price)}</td><td>${escapeHtml(item.line_total)}</td></tr>`).join("");
  const html = documentHtml("Invoice", document.invoice_number, clientResult.data?.company_name ?? "", document.issue_date, document.due_date, document.subtotal, document.tax_total, document.total, document.notes, rows);
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

function documentHtml(
  label: string,
  number: string,
  clientName: string,
  issueDate: string,
  endDate: string,
  subtotal: number,
  taxTotal: number,
  total: number,
  notes: string | null,
  rows: string
) {
  const endLabel = label === "Quotation" ? "Expires" : "Due";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(label)} ${escapeHtml(number)}</title><style>
  body{font-family:Arial,sans-serif;color:#101828;max-width:900px;margin:40px auto;padding:24px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #dde5f0;padding:10px;text-align:left}th:last-child,td:last-child{text-align:right}.totals{margin-left:auto;width:320px}.actions{position:fixed;top:12px;right:12px}@media print{.actions{display:none}}
  </style></head><body><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div>
  <h1>${escapeHtml(label)} ${escapeHtml(number)}</h1><p>${escapeHtml(clientName)}</p>
  <p>Issued: ${escapeHtml(issueDate)} &nbsp; ${endLabel}: ${escapeHtml(endDate)}</p>
  <table><thead><tr><th>Description</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="totals"><tbody><tr><th>Subtotal</th><td>USD ${escapeHtml(subtotal)}</td></tr><tr><th>Tax</th><td>USD ${escapeHtml(taxTotal)}</td></tr><tr><th>Total</th><td>USD ${escapeHtml(total)}</td></tr></tbody></table>
  ${notes ? `<h2>Notes</h2><p>${escapeHtml(notes)}</p>` : ""}
  </body></html>`;
}
