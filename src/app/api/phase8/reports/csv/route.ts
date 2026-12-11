import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { excelSafeCsv } from "@/lib/csv";

export async function GET(request: NextRequest) {
  if (!isPhase8Enabled()) {
    return NextResponse.json({ message: "Reports are not enabled." }, { status: 404 });
  }
  await requireAdminProfile();
  const from = z.iso.date().safeParse(request.nextUrl.searchParams.get("from"));
  const to = z.iso.date().safeParse(request.nextUrl.searchParams.get("to"));
  if (!from.success || !to.success) {
    return NextResponse.json({ message: "Choose valid report dates." }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const [timeResult, projectsResult, ticketsResult, workResult] = await Promise.all([
    supabase.from("time_entries").select("work_date,hours,client_id,project_id").gte("work_date", from.data).lte("work_date", to.data),
    supabase.from("projects").select("name,status,client_id"),
    supabase.from("tickets").select("subject,status,created_at").gte("created_at", `${from.data}T00:00:00Z`).lte("created_at", `${to.data}T23:59:59Z`),
    supabase.from("work_requests").select("title,status,created_at").gte("created_at", `${from.data}T00:00:00Z`).lte("created_at", `${to.data}T23:59:59Z`),
  ]);
  if (timeResult.error) throw timeResult.error;
  if (projectsResult.error) throw projectsResult.error;
  if (ticketsResult.error) throw ticketsResult.error;
  if (workResult.error) throw workResult.error;

  const rows: (string | number | boolean | null)[][] = [
    ["Report", "Date", "Name", "Status", "Hours"],
    ...timeResult.data.map((row) => ["Time", row.work_date, row.project_id ?? row.client_id, "", Number(row.hours)]),
    ...projectsResult.data.map((row) => ["Project", "", row.name, row.status, ""]),
    ...ticketsResult.data.map((row) => ["Ticket", row.created_at, row.subject, row.status, ""]),
    ...workResult.data.map((row) => ["Work request", row.created_at, row.title, row.status, ""]),
  ];
  return new NextResponse(excelSafeCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="workspace-report-${from.data}-${to.data}.csv"`,
      "cache-control": "no-store",
    },
  });
}
