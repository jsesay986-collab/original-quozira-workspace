import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireFinanceAccess } from "@/lib/finance/access";
import { budgetPeriodLabel } from "@/lib/finance/budgets";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ budgetId: string }> }
) {
  const { budgetId } = await params;
  const { supabase } = await requireFinanceAccess("view");
  const { data: budget, error } = await supabase
    .from("finance_budgets")
    .select("*")
    .eq("id", budgetId)
    .maybeSingle();
  if (error) throw error;
  if (!budget) {
    return NextResponse.json({ message: "Budget not found." }, { status: 404 });
  }

  const { data: expenses, error: expensesError } = await supabase
    .from("expenses")
    .select("expense_date, amount, currency, category_id, status, deleted_at")
    .limit(10000);
  if (expensesError) throw expensesError;

  const prefix = `${budget.budget_year}-${String(budget.budget_month ?? 0).padStart(2, "0")}`;
  const softDelete = isFinanceSoftDeleteEnabled();
  let actual = 0;
  for (const expense of expenses ?? []) {
    if (expense.status !== "active") continue;
    if (softDelete && expense.deleted_at !== null) continue;
    if (expense.currency !== budget.currency) continue;
    if (budget.expense_category_id && expense.category_id !== budget.expense_category_id)
      continue;
    if (budget.budget_month === null) {
      if (!expense.expense_date.startsWith(`${budget.budget_year}-`)) continue;
    } else if (!expense.expense_date.startsWith(prefix)) {
      continue;
    }
    actual += expense.amount;
  }

  let categoryName = "All expenses";
  if (budget.expense_category_id) {
    const { data: category, error: categoryError } = await supabase
      .from("expense_categories")
      .select("name")
      .eq("id", budget.expense_category_id)
      .maybeSingle();
    if (categoryError) throw categoryError;
    categoryName = category?.name ?? "Category unavailable";
  }

  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);
  const margin = 48;
  const contentRight = page.getWidth() - margin;

  try {
    const logoBytes = await readFile(path.join(process.cwd(), "public", "quozira-document.png"));
    const logo = await pdf.embedPng(logoBytes);
    const logoWidth = 150;
    const logoHeight = (logo.height / logo.width) * logoWidth;
    page.drawImage(logo, {
      x: contentRight - logoWidth,
      y: page.getHeight() - margin - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });
  } catch {
    // PDF export remains available if the optional brand asset is unavailable.
  }

  page.drawText("Budget", {
    x: margin,
    y: page.getHeight() - 82,
    size: 26,
    font: bold,
    color: rgb(0.05, 0.1, 0.16),
  });

  const rows: [string, string][] = [
    ["Name", budget.name],
    ["Period", budgetPeriodLabel(budget)],
    ["Expense category", categoryName],
    ["Status", String(budget.status)],
    ["Currency", budget.currency],
    ["Budget amount", `${Number(budget.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${budget.currency}`],
    ["Actual spend", `${actual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${budget.currency}`],
    ["Remaining", `${(Number(budget.amount) - actual).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${budget.currency}`],
  ];

  let y = page.getHeight() - 130;
  for (const [label, value] of rows) {
    page.drawText(label, { x: margin, y, size: 10, font: bold, color: rgb(0.34, 0.39, 0.46) });
    page.drawText(value, { x: 180, y, size: 11, font: regular, color: rgb(0.05, 0.1, 0.16), maxWidth: contentRight - 180 });
    y -= 30;
  }

  y -= 10;
  page.drawText("Notes", { x: margin, y, size: 11, font: bold, color: rgb(0.05, 0.1, 0.16) });
  y -= 20;
  const notes = budget.notes || "No notes recorded.";
  page.drawText(notes, { x: margin, y, size: 10, font: regular, color: rgb(0.05, 0.1, 0.16), maxWidth: contentRight - margin, lineHeight: 14 });

  const bytes = await pdf.save();
  const safeName =
    budget.name
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || budgetId;
  const body = new Uint8Array(bytes);
  return new NextResponse(body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="budget-${safeName}.pdf"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
