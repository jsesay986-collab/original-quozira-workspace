import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireActiveProfile,
  requireClientProfile,
} from "@/lib/auth/guards";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireFinanceAccess } from "@/lib/finance/access";
import { getInvoiceDisplayStatus } from "@/lib/phase7/documents";
import {
  renderFinancialDocumentPdf,
  type FinancialDocumentPdfInput,
} from "@/lib/phase7/pdf";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { getWorkspaceSettings } from "@/lib/admin/settings";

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

  const activeProfile = await requireActiveProfile();
  if (activeProfile.role === "client" && kind !== "invoice") {
    return NextResponse.json({ message: "Document not found." }, { status: 404 });
  }
  const financeAccess =
    activeProfile.role === "client"
      ? null
      : await requireFinanceAccess("view");
  const profile =
    financeAccess?.profile ?? (await requireClientProfile());
  const supabase =
    financeAccess?.supabase ?? (await createSupabaseServerClient());
  const workspaceSettings = await getWorkspaceSettings(supabase);
  const downloadPdf = request.nextUrl.searchParams.get("format") === "pdf";
  const requestedLanguage = request.nextUrl.searchParams.get("lang");
  const language =
    requestedLanguage === "fr" ||
    requestedLanguage === "es" ||
    requestedLanguage === "pt"
      ? requestedLanguage
      : "en";
  if (kind === "quotation") {
    const { data: document, error } = await supabase
      .from("quotations")
      .select("id, quotation_number, client_id, issue_date, expiry_date, status, currency, subtotal, tax_total, total, notes")
      .eq("id", documentIdResult.data)
      .maybeSingle();
    if (error) throw error;
    if (!document) return NextResponse.json({ message: "Document not found." }, { status: 404 });
    const [clientResult, itemsResult] = await Promise.all([
      supabase.from("clients").select("company_name, legal_name, billing_email, billing_address, country").eq("id", document.client_id).maybeSingle(),
      supabase.from("quotation_items").select("description, quantity, unit_price, line_total").eq("quotation_id", document.id).order("sort_order"),
    ]);
    if (clientResult.error) throw clientResult.error;
    if (itemsResult.error) throw itemsResult.error;
    const pdfInput: FinancialDocumentPdfInput = {
      label: "Quotation",
      language,
      number: document.quotation_number,
      clientName: clientResult.data?.company_name ?? "",
      clientEmail: clientResult.data?.billing_email,
      clientAddress: clientResult.data?.billing_address,
      clientCountry: clientResult.data?.country,
      issueDate: document.issue_date,
      endDate: document.expiry_date,
      endLabel: "Expires",
      status: document.status,
      currency: document.currency,
      subtotal: Number(document.subtotal),
      taxTotal: Number(document.tax_total),
      total: Number(document.total),
      notes: document.notes,
      issuerName: workspaceSettings.companyName || "Quozira",
      issuerLegalName: workspaceSettings.legalName,
      issuerEmail: workspaceSettings.financeEmail || workspaceSettings.billingEmail,
      issuerPhone: workspaceSettings.phone,
      issuerAddress: workspaceSettings.address,
      items: itemsResult.data.map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unit_price),
        lineTotal: Number(item.line_total),
      })),
    };
    await recordAuditEvent(
      supabase,
      {
        actor_id: profile.id,
        action: `${profile.role === "client" ? "portal" : "finance"}.quotation_document_viewed`,
        entity_type: "quotation",
        entity_id: document.id,
      },
      createSupabaseAdminClient()
    );
    if (downloadPdf) return pdfResponse(pdfInput, document.id);
    const rows = itemsResult.data.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(item.unit_price)}</td><td>${escapeHtml(item.line_total)}</td></tr>`).join("");
    const html = documentHtml("Quotation", document.quotation_number, clientResult.data?.company_name ?? "", document.issue_date, document.expiry_date, document.status, document.currency, document.subtotal, document.tax_total, document.total, document.notes, rows);
    return new NextResponse(html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }

  const { data: document, error } = await supabase
    .from("invoices")
    .select("id, invoice_number, client_id, issue_date, due_date, status, currency, subtotal, tax_total, total, amount_paid, balance_due, notes")
    .eq("id", documentIdResult.data)
    .maybeSingle();
  if (error) throw error;
  if (!document) return NextResponse.json({ message: "Document not found." }, { status: 404 });
  const [clientResult, itemsResult] = await Promise.all([
    supabase.from("clients").select("company_name, legal_name, billing_email, billing_address, country").eq("id", document.client_id).maybeSingle(),
    supabase.from("invoice_items").select("description, quantity, unit_price, line_total").eq("invoice_id", document.id).order("sort_order"),
  ]);
  if (clientResult.error) throw clientResult.error;
  if (itemsResult.error) throw itemsResult.error;
  const pdfInput: FinancialDocumentPdfInput = {
    label: "Invoice",
    language,
    number: document.invoice_number,
    clientName: clientResult.data?.company_name ?? "",
    clientEmail: clientResult.data?.billing_email,
    clientAddress: clientResult.data?.billing_address,
    clientCountry: clientResult.data?.country,
    issueDate: document.issue_date,
    endDate: document.due_date,
    endLabel: "Due",
    status: getInvoiceDisplayStatus(
      document.status,
      document.due_date,
      Number(document.balance_due)
    ),
    currency: document.currency,
    subtotal: Number(document.subtotal),
    taxTotal: Number(document.tax_total),
    total: Number(document.total),
    notes: document.notes,
    issuerName: workspaceSettings.companyName || "Quozira",
    issuerLegalName: workspaceSettings.legalName,
    issuerEmail: workspaceSettings.financeEmail || workspaceSettings.billingEmail,
    issuerPhone: workspaceSettings.phone,
    issuerAddress: workspaceSettings.address,
    amountPaid: Number(document.amount_paid),
    balanceDue: Number(document.balance_due),
    items: itemsResult.data.map((item) => ({
      description: item.description,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      lineTotal: Number(item.line_total),
    })),
  };
  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: `${profile.role === "client" ? "portal" : "finance"}.invoice_document_viewed`,
      entity_type: "invoice",
      entity_id: document.id,
    },
    createSupabaseAdminClient()
  );
  if (downloadPdf) return pdfResponse(pdfInput, document.id);
  const rows = itemsResult.data.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(item.unit_price)}</td><td>${escapeHtml(item.line_total)}</td></tr>`).join("");
  const html = documentHtml("Invoice", document.invoice_number, clientResult.data?.company_name ?? "", document.issue_date, document.due_date, pdfInput.status, document.currency, document.subtotal, document.tax_total, document.total, document.notes, rows, Number(document.amount_paid), Number(document.balance_due));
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
  status: string,
  currency: string,
  subtotal: number,
  taxTotal: number,
  total: number,
  notes: string | null,
  rows: string,
  amountPaid?: number,
  balanceDue?: number
) {
  const endLabel = label === "Quotation" ? "Expires" : "Due";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(label)} ${escapeHtml(number)}</title><style>
  body{font-family:Arial,sans-serif;color:#101828;max-width:900px;margin:40px auto;padding:24px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #dde5f0;padding:10px;text-align:left}th:last-child,td:last-child{text-align:right}.totals{margin-left:auto;width:320px}.actions{position:fixed;top:12px;right:12px}@media print{.actions{display:none}}
  </style></head><body><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div>
  <h1>${escapeHtml(label)} ${escapeHtml(number)}</h1><p>${escapeHtml(clientName)}</p>
  <p>Issued: ${escapeHtml(issueDate)} &nbsp; ${endLabel}: ${escapeHtml(endDate)} &nbsp; Status: ${escapeHtml(status)}</p>
  <table><thead><tr><th>Description</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="totals"><tbody><tr><th>Subtotal</th><td>${escapeHtml(currency)} ${escapeHtml(subtotal)}</td></tr><tr><th>Tax</th><td>${escapeHtml(currency)} ${escapeHtml(taxTotal)}</td></tr><tr><th>Total</th><td>${escapeHtml(currency)} ${escapeHtml(total)}</td></tr>${amountPaid !== undefined && balanceDue !== undefined ? `<tr><th>Paid</th><td>${escapeHtml(currency)} ${escapeHtml(amountPaid)}</td></tr><tr><th>Balance due</th><td>${escapeHtml(currency)} ${escapeHtml(balanceDue)}</td></tr>` : ""}</tbody></table>
  ${notes ? `<h2>Notes</h2><p>${escapeHtml(notes)}</p>` : ""}
  </body></html>`;
}

async function pdfResponse(
  input: FinancialDocumentPdfInput,
  documentId: string
) {
  const bytes = await renderFinancialDocumentPdf(input);
  const responseBody = new Uint8Array(bytes.byteLength);
  responseBody.set(bytes);
  const safeNumber = input.number
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || documentId;
  return new NextResponse(responseBody.buffer, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${input.label.toLowerCase()}-${safeNumber}.pdf"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
