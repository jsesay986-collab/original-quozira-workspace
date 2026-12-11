import { NextRequest, NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import {
  getExpenseCategories,
  getExpenses,
  getFinanceClients,
  getPayments,
} from "@/lib/finance/data";
import { categoriesCsv, expensesCsv, paymentsCsv } from "@/lib/finance/csv";
import { recordAuditEvent } from "@/lib/auth/audit";
import { z } from "zod";

const dateSchema = z.iso.date();

export async function GET(request: NextRequest) {
  const { profile, supabase } = await requireFinanceAccess("full");
  const softDeleteEnabled = isFinanceSoftDeleteEnabled();
  const params = request.nextUrl.searchParams;
  const recordType = params.get("type");
  const includeVoidedValue = params.get("include_voided");
  const includeVoided = includeVoidedValue === "on";
  const includeDeletedValue = params.get("include_deleted");
  const includeDeleted = includeDeletedValue === "on";

  if (
    (recordType !== "payments" &&
      recordType !== "expenses" &&
      recordType !== "categories") ||
    (includeVoidedValue !== null &&
      includeVoidedValue !== "on" &&
      includeVoidedValue !== "off") ||
    (includeDeletedValue !== null &&
      includeDeletedValue !== "on" &&
      includeDeletedValue !== "off")
  ) {
    return NextResponse.json(
      { error: "Choose a valid finance export type." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  if (includeDeleted && !softDeleteEnabled) {
    return NextResponse.json(
      { error: "Deleted-record export is disabled until its database migration is applied and verified." },
      { status: 409, headers: { "cache-control": "no-store" } }
    );
  }

  if (recordType === "categories") {
    const categories = await getExpenseCategories(supabase);
    const contents = categoriesCsv(categories);

    await recordAuditEvent(supabase, {
      actor_id: profile.id,
      action: "finance.export.categories",
      entity_type: "finance_export",
      new_data: {
        record_type: "categories",
        record_count: categories.length,
      },
    });

    return csvResponse(contents, "quozira-categories.csv");
  }

  const parsedFrom = dateSchema.safeParse(params.get("from"));
  const parsedThrough = dateSchema.safeParse(params.get("through"));
  if (
    !parsedFrom.success ||
    !parsedThrough.success ||
    parsedFrom.data > parsedThrough.data
  ) {
    return NextResponse.json(
      { error: "Choose valid start and end dates." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  const from = parsedFrom.data;
  const through = parsedThrough.data;
  const clients = await getFinanceClients(supabase);

  if (recordType === "payments") {
    const payments = await getPayments(supabase, from, through);
    const auditResult = softDeleteEnabled
      ? await supabase.rpc("log_finance_export", {
          export_kind: recordType,
          export_from: from,
          export_through: through,
          include_voided: includeVoided,
          include_deleted: includeDeleted,
        })
      : await supabase.rpc("log_finance_export", {
          export_kind: recordType,
          export_from: from,
          export_through: through,
          include_voided: includeVoided,
        });

    if (auditResult.error) {
      throw auditResult.error;
    }

    return csvResponse(
      paymentsCsv(
        payments,
        clients,
        from,
        through,
        includeVoided,
        includeDeleted,
        softDeleteEnabled
      ),
      `quozira-${recordType}-${from}-${through}.csv`
    );
  }

  const [expenses, categories] = await Promise.all([
    getExpenses(supabase, from, through),
    getExpenseCategories(supabase),
  ]);
  const auditResult = softDeleteEnabled
    ? await supabase.rpc("log_finance_export", {
        export_kind: recordType,
        export_from: from,
        export_through: through,
        include_voided: includeVoided,
        include_deleted: includeDeleted,
      })
    : await supabase.rpc("log_finance_export", {
        export_kind: recordType,
        export_from: from,
        export_through: through,
        include_voided: includeVoided,
      });

  if (auditResult.error) {
    throw auditResult.error;
  }

  return csvResponse(
    expensesCsv(
      expenses,
      categories,
      clients,
      from,
      through,
      includeVoided,
      includeDeleted,
      softDeleteEnabled
    ),
    `quozira-${recordType}-${from}-${through}.csv`
  );
}

function csvResponse(contents: string, filename: string) {
  return new NextResponse(contents, {
    headers: {
      "cache-control": "no-store",
      "content-disposition": `attachment; filename="${filename}"`,
      "content-type": "text/csv; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
