import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireFinanceAccess } from "@/lib/finance/access";
import { getExpenseCategories, getFinanceClients } from "@/lib/finance/data";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ expenseId: string }> }
) {
  const { expenseId } = await params;
  const { supabase } = await requireFinanceAccess("view");
  const { data: expense, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", expenseId)
    .maybeSingle();
  if (error) throw error;
  if (!expense) {
    return NextResponse.json({ message: "Expense not found." }, { status: 404 });
  }

  const [categories, clients] = await Promise.all([
    getExpenseCategories(supabase),
    getFinanceClients(supabase),
  ]);
  const category = categories.find((item) => item.id === expense.category_id);
  const client = clients.find((item) => item.client_id === expense.client_id);

  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);
  const margin = 48;
  const right = page.getWidth() - margin;

  try {
    const logoBytes = await readFile(path.join(process.cwd(), "public", "quozira-document.png"));
    const logo = await pdf.embedPng(logoBytes);
    const logoWidth = 150;
    const logoHeight = (logo.height / logo.width) * logoWidth;
    page.drawImage(logo, {
      x: right - logoWidth,
      y: page.getHeight() - margin - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });
  } catch {
    // PDF export remains available if the optional brand asset is unavailable.
  }

  page.drawText("Expense", {
    x: margin,
    y: page.getHeight() - 82,
    size: 26,
    font: bold,
    color: rgb(0.05, 0.1, 0.16),
  });

  const rows: [string, string][] = [
    ["Payee", expense.payee],
    ["Expense date", expense.expense_date],
    ["Category", category?.name ?? "Unlisted category"],
    ["Amount", `${expense.amount.toFixed(2)} ${expense.currency}`],
    ["Status", expense.status],
    ["Client", expense.client_id ? (client?.company_name ?? "Client unavailable") : "None"],
    ["Reference", expense.note ?? "None"],
  ];

  let y = page.getHeight() - 130;
  for (const [label, value] of rows) {
    page.drawText(label, { x: margin, y, size: 10, font: bold, color: rgb(0.34, 0.39, 0.46) });
    page.drawText(value, { x: 180, y, size: 11, font: regular, color: rgb(0.05, 0.1, 0.16), maxWidth: right - 180 });
    y -= 30;
  }

  y -= 10;
  page.drawText("Description", { x: margin, y, size: 11, font: bold, color: rgb(0.05, 0.1, 0.16) });
  y -= 20;
  page.drawText(expense.note || "No description recorded.", {
    x: margin,
    y,
    size: 10,
    font: regular,
    color: rgb(0.05, 0.1, 0.16),
    maxWidth: right - margin,
    lineHeight: 14,
  });

  if (expense.status === "void") {
    y -= 55;
    page.drawText(`Voided: ${expense.void_reason || "No reason recorded."}`, {
      x: margin,
      y,
      size: 10,
      font: regular,
      color: rgb(0.55, 0.1, 0.1),
      maxWidth: right - margin,
    });
  }

  const bytes = await pdf.save();
  const safeName =
    expense.payee
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || expenseId;
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="expense-${safeName}.pdf"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
