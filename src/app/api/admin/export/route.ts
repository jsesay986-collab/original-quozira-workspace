import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireAdminProfile } from "@/lib/auth/guards";
import { getAllClientCompaniesForExport } from "@/lib/clients/data";
import { excelSafeCsv } from "@/lib/csv";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const dateSchema = z.iso.date();
const auditPageSize = 500;
const maxAuditRows = 50_000;

type AuditExportRow = Pick<
  Database["public"]["Tables"]["audit_logs"]["Row"],
  "id" | "actor_id" | "action" | "entity_type" | "entity_id" | "created_at"
>;

export async function GET(request: NextRequest) {
  const profile = await requireAdminProfile();
  const params = request.nextUrl.searchParams;
  const exportType = params.get("type");

  if (exportType !== "clients" && exportType !== "audit_logs") {
    return NextResponse.json(
      { error: "Choose a valid admin export type." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  const supabase = await createSupabaseServerClient();
  let contents: string;
  let filename: string;
  let recordCount: number;
  let exportRange: { from: string; through: string } | undefined;

  if (exportType === "clients") {
    const clients = await getAllClientCompaniesForExport(supabase);
    contents = excelSafeCsv([
      [
        "id",
        "company_name",
        "legal_name",
        "billing_email",
        "billing_address",
        "country",
        "industry",
        "status",
        "account_manager_id",
        "created_at",
        "updated_at",
      ],
      ...clients.map((client) => [
        client.id,
        client.company_name,
        client.legal_name,
        client.billing_email,
        client.billing_address,
        client.country,
        client.industry,
        client.status,
        client.account_manager_id,
        client.created_at,
        client.updated_at,
      ]),
    ]);
    filename = "quozira-clients.csv";
    recordCount = clients.length;
  } else {
    const parsedFrom = dateSchema.safeParse(params.get("from"));
    const parsedThrough = dateSchema.safeParse(params.get("through"));

    if (
      !parsedFrom.success ||
      !parsedThrough.success ||
      parsedFrom.data > parsedThrough.data
    ) {
      return NextResponse.json(
        { error: "Choose valid start and end dates for the audit export." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }

    exportRange = { from: parsedFrom.data, through: parsedThrough.data };
    const throughExclusive = new Date(
      `${parsedThrough.data}T00:00:00.000Z`
    );
    throughExclusive.setUTCDate(throughExclusive.getUTCDate() + 1);
    const rows: AuditExportRow[] = [];

    for (let offset = 0; ; offset += auditPageSize) {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id, actor_id, action, entity_type, entity_id, created_at")
        .gte("created_at", `${parsedFrom.data}T00:00:00.000Z`)
        .lt("created_at", throughExclusive.toISOString())
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + auditPageSize - 1);

      if (error) {
        throw error;
      }

      if (rows.length + data.length > maxAuditRows) {
        return NextResponse.json(
          {
            error:
              "This date range contains more than 50,000 audit rows. Choose a narrower range.",
          },
          { status: 413, headers: { "cache-control": "no-store" } }
        );
      }

      rows.push(...data);
      if (data.length < auditPageSize) {
        break;
      }
    }

    contents = excelSafeCsv([
      [
        "id",
        "created_at",
        "actor_id",
        "action",
        "entity_type",
        "entity_id",
        "range_from",
        "range_through",
      ],
      ...rows.map((event) => [
        event.id,
        event.created_at,
        event.actor_id,
        event.action,
        event.entity_type,
        event.entity_id,
        parsedFrom.data,
        parsedThrough.data,
      ]),
    ]);
    filename = `quozira-audit-logs-${parsedFrom.data}-${parsedThrough.data}.csv`;
    recordCount = rows.length;
  }

  await recordAuditEvent(supabase, {
    actor_id: profile.id,
    action:
      exportType === "clients"
        ? "clients.export_csv"
        : "audit_logs.export_csv",
    entity_type: "data_export",
    new_data: {
      record_type: exportType,
      record_count: recordCount,
      range_from: exportRange?.from ?? null,
      range_through: exportRange?.through ?? null,
    },
  });

  return new NextResponse(contents, {
    headers: {
      "cache-control": "no-store",
      "content-disposition": `attachment; filename="${filename}"`,
      "content-type": "text/csv; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
