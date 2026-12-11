import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/auth/guards";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { excelSafeCsv } from "@/lib/csv";

export async function GET(request: NextRequest) {
  if (!isPhase8Enabled()) {
    return NextResponse.json({ message: "Reports are not enabled." }, { status: 404 });
  }
  const profile = await requireAdminProfile();
  const from = z.iso.date().safeParse(request.nextUrl.searchParams.get("from"));
  const to = z.iso.date().safeParse(request.nextUrl.searchParams.get("to"));
  if (!from.success || !to.success) {
    return NextResponse.json({ message: "Choose valid report dates." }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const start = `${from.data}T00:00:00Z`;
  const end = `${to.data}T23:59:59.999Z`;
  const [timeResult, projectsResult, ticketsResult, workResult] = await Promise.all([
    supabase.from("time_entries").select("work_date,hours,client_id,project_id").gte("work_date", from.data).lte("work_date", to.data),
    supabase.from("projects").select("name,status,client_id,created_at").gte("created_at", start).lte("created_at", end),
    supabase.from("tickets").select("id,created_by,subject,status,created_at").gte("created_at", start).lte("created_at", end),
    supabase.from("work_requests").select("title,status,created_at").gte("created_at", start).lte("created_at", end),
  ]);
  if (timeResult.error) throw timeResult.error;
  if (projectsResult.error) throw projectsResult.error;
  if (ticketsResult.error) throw ticketsResult.error;
  if (workResult.error) throw workResult.error;

  const ticketIds = ticketsResult.data.map((ticket) => ticket.id);
  let comments: {
    ticket_id: string;
    author_id: string;
    created_at: string;
  }[] = [];
  let profiles: { id: string; role: string }[] = [];
  if (ticketIds.length > 0) {
    const commentsResult = await supabase
      .from("ticket_comments")
      .select("ticket_id,author_id,created_at")
      .in("ticket_id", ticketIds)
      .eq("is_internal", false)
      .gte("created_at", start)
      .lte("created_at", end)
      .order("created_at");
    if (commentsResult.error) throw commentsResult.error;
    comments = commentsResult.data;

    const profileIds = Array.from(
      new Set([
        ...ticketsResult.data.map((ticket) => ticket.created_by),
        ...comments.map((comment) => comment.author_id),
      ])
    );
    if (profileIds.length > 0) {
      const profileResult = await supabase
        .from("profiles")
        .select("id,role")
        .in("id", profileIds);
      if (profileResult.error) throw profileResult.error;
      profiles = profileResult.data;
    }
  }

  const staffProfileIds = new Set(
    profiles
      .filter((profile) => profile.role !== "client")
      .map((profile) => profile.id)
  );
  const firstStaffReply = new Map<string, string>();
  for (const comment of comments) {
    if (
      staffProfileIds.has(comment.author_id) &&
      !firstStaffReply.has(comment.ticket_id)
    ) {
      firstStaffReply.set(comment.ticket_id, comment.created_at);
    }
  }

  const rows: (string | number | boolean | null)[][] = [
    ["Report", "Date", "Name", "Status", "Value", "Currency", "Details"],
    ...timeResult.data.map((row) => ["Time", row.work_date, row.project_id ?? row.client_id, "", Number(row.hours), "", "Hours"]),
    ...projectsResult.data.map((row) => ["Project", row.created_at, row.name, row.status, "", "", row.client_id]),
    ...ticketsResult.data.map((ticket) => {
      const firstReply = firstStaffReply.get(ticket.id);
      const responseMinutes = firstReply
        ? Math.max(
            0,
            Math.round(
              (new Date(firstReply).getTime() -
                new Date(ticket.created_at).getTime()) /
                60_000
            )
          )
        : null;
      return [
        "Ticket",
        ticket.created_at,
        ticket.subject,
        ticket.status,
        responseMinutes,
        "minutes",
        firstReply ? "First staff response" : "No staff response in date range",
      ];
    }),
    ...workResult.data.map((row) => ["Work request", row.created_at, row.title, row.status, "", "", ""]),
  ];

  if (await userHasFinanceAccess(profile, "view")) {
    const [paymentsResult, invoicesResult] = await Promise.all([
      supabase
        .from("payments_received")
        .select("received_on,invoice_reference,amount,currency,method")
        .eq("status", "active")
        .gte("received_on", from.data)
        .lte("received_on", to.data),
      supabase
        .from("invoices")
        .select("invoice_number,status,due_date,issue_date,balance_due,currency")
        .in("status", ["sent", "partial"])
        .gt("balance_due", 0)
        .gte("issue_date", from.data)
        .lte("issue_date", to.data),
    ]);
    if (paymentsResult.error) throw paymentsResult.error;
    if (invoicesResult.error) throw invoicesResult.error;

    rows.push(
      ...paymentsResult.data.map((payment) => [
        "Revenue",
        payment.received_on,
        payment.invoice_reference ?? "",
        "Received",
        Number(payment.amount),
        payment.currency,
        payment.method,
      ]),
      ...invoicesResult.data.map((invoice) => [
        "Outstanding balance",
        invoice.issue_date,
        invoice.invoice_number,
        invoice.due_date < new Date().toISOString().slice(0, 10)
          ? "Overdue"
          : invoice.status,
        Number(invoice.balance_due),
        invoice.currency,
        `Due ${invoice.due_date}`,
      ])
    );
  }
  return new NextResponse(excelSafeCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="workspace-report-${from.data}-${to.data}.csv"`,
      "cache-control": "no-store",
    },
  });
}
