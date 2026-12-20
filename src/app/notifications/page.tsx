import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import {
  getHomePathForRole,
  requireActiveProfile,
} from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getEmailConfigurationStatus } from "@/lib/phase6/email";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { NotificationPreferencesForm, TestEmailForm } from "./preference-forms";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { isPhase8Enabled } from "@/lib/phase8/availability";

export const instant = false;

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-600">Loading notifications...</p>}
    >
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  await io();
  if (!isPhase6Enabled()) notFound();
  const profile = await requireActiveProfile();
  const overviewAction = (
    <Link
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--brand-border)] px-4 text-sm font-semibold transition-colors hover:bg-[var(--brand-surface)]"
      href={getHomePathForRole(profile.role)}
    >
      <ArrowLeft aria-hidden="true" size={16} />
      Back to overview
    </Link>
  );
  const staffWorkTrackingEnabled = isStaffWorkTrackingEnabled();
  const phase8Enabled = isPhase8Enabled();
  const supabase = await createSupabaseServerClient();
  const [notificationsResult, preferencesResult, attemptsResult] =
    await Promise.all([
      supabase
        .from("notifications")
        .select("id, type, title, body, entity_type, entity_id, read_at, created_at")
        .eq("recipient_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("notification_preferences")
        .select(
          "in_app_enabled, email_enabled, ticket_updates, work_request_updates, chat_messages"
        )
        .eq("recipient_id", profile.id)
        .maybeSingle(),
      profile.role === "super_admin" || profile.role === "admin"
        ? supabase
            .from("email_attempts")
            .select("id, recipient_email, template_type, status, provider, error_code, created_at, completed_at")
            .order("created_at", { ascending: false })
            .limit(20)
        : Promise.resolve({ data: null, error: null }),
    ]);
  const billingPreferenceResult = staffWorkTrackingEnabled
    ? await supabase
          .from("notification_preferences")
          .select("billing_updates")
          .eq("recipient_id", profile.id)
          .maybeSingle()
    : null;
  const documentPreferenceResult = phase8Enabled
    ? await supabase
        .from("notification_preferences")
        .select("document_updates")
        .eq("recipient_id", profile.id)
        .maybeSingle()
    : null;

  const queryErrors = [
    { operation: "notifications", error: notificationsResult.error },
    { operation: "notification preferences", error: preferencesResult.error },
    {
        operation: "billing notification preference",
        error: billingPreferenceResult?.error ?? null,
    },
    {
      operation: "document notification preference",
      error: documentPreferenceResult?.error ?? null,
    },
    { operation: "email attempts", error: attemptsResult.error },
  ].filter(({ error }) => error !== null);

  if (queryErrors.length > 0) {
    const schemaMissing = queryErrors.some(
      ({ error }) =>
        error?.code === "42P01" || error?.code === "PGRST205"
    );

    if (!schemaMissing) {
      console.error(
        "Phase 6 notification data could not be loaded",
        queryErrors.map(({ operation, error }) => ({
          operation,
          code: error?.code,
          message: error?.message,
        }))
      );
      return (
        <div className="space-y-7">
          <PageHeader
            actions={overviewAction}
            eyebrow="Workspace"
            title="Notifications"
          />
          <Card className="border-red-200 bg-red-50 p-5">
            <h2 className="font-semibold text-red-950">
              Notifications could not be loaded
            </h2>
            <p className="mt-2 text-sm leading-6 text-red-900">
              The notification tables are present, but the app could not read
              them. Refresh the page; if the issue continues, contact the
              workspace administrator.
            </p>
          </Card>
        </div>
      );
    }

    return (
      <div className="space-y-7">
        <PageHeader
          actions={overviewAction}
          eyebrow="Workspace"
          title="Notifications"
        />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">Phase 6 migration pending</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The notification UI is enabled locally, but the hosted notification tables have not been applied yet.
          </p>
        </Card>
      </div>
    );
  }

  if (notificationsResult.data === null) {
    console.error("Phase 6 notification query returned no data");
    return (
      <div className="space-y-7">
        <PageHeader
          actions={overviewAction}
          eyebrow="Workspace"
          title="Notifications"
        />
        <Card className="border-red-200 bg-red-50 p-5">
          <h2 className="font-semibold text-red-950">
            Notifications could not be loaded
          </h2>
          <p className="mt-2 text-sm leading-6 text-red-900">
            Refresh the page; if the issue continues, contact the workspace
            administrator.
          </p>
        </Card>
      </div>
    );
  }

  const preferences = {
    ...(preferencesResult.data ?? {
      in_app_enabled: true,
      email_enabled: false,
      ticket_updates: true,
      work_request_updates: true,
      chat_messages: true,
    }),
    billing_updates: billingPreferenceResult?.data?.billing_updates ?? true,
    document_updates: documentPreferenceResult?.data?.document_updates ?? true,
  };
  const emailStatus = getEmailConfigurationStatus();
  const successfulTest = attemptsResult.data?.find(
    (attempt) =>
      attempt.template_type === "test_email" && attempt.status === "sent"
  );
  const emailStatusMessage = successfulTest
    ? `A test email was sent successfully on ${new Date(successfulTest.completed_at ?? successfulTest.created_at).toLocaleString()}.`
    : emailStatus.message;
  const unreadCount = notificationsResult.data.filter(
    (notification) => notification.read_at === null
  ).length;

  return (
    <div className="space-y-7">
      <PageHeader
        actions={overviewAction}
        eyebrow="Workspace"
        title="Notifications"
        description={`${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}.`}
      />

      <section className="space-y-3">
        {notificationsResult.data.length === 0 ? (
          <EmptyState
            title="No notifications"
            description="New ticket, work-request, assignment, and chat updates will appear here."
          />
        ) : (
          notificationsResult.data.map((notification) => (
            <Card
              className={notification.read_at ? "p-5" : "border-blue-200 bg-blue-50 p-5"}
              key={notification.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{notification.title}</h2>
                  <p className="mt-1 text-sm leading-6 text-zinc-600">
                    {notification.body}
                  </p>
                  <time
                    className="mt-2 block text-xs text-zinc-500"
                    dateTime={notification.created_at}
                  >
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </div>
                {notification.read_at === null && (
                  <form action={async (formData: FormData) => {
                    "use server";
                    const { markNotificationRead } = await import("./actions");
                    await markNotificationRead({}, formData);
                  }}>
                    <input name="notificationId" type="hidden" value={notification.id} />
                    <button
                      className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium"
                      type="submit"
                    >
                      Mark read
                    </button>
                  </form>
                )}
              </div>
            </Card>
          ))
        )}
      </section>

      <NotificationPreferencesForm
        preferences={preferences}
        showBillingUpdates={staffWorkTrackingEnabled}
        showDocumentUpdates={phase8Enabled}
      />

      {(profile.role === "super_admin" || profile.role === "admin") && (
        <section className="space-y-4">
          <Card className="space-y-3 p-5">
            <h2 className="text-lg font-semibold">Email delivery</h2>
            <p className="text-sm leading-6 text-zinc-600">{emailStatusMessage}</p>
            <TestEmailForm />
          </Card>

          <Card className="p-5">
            <h2 className="text-lg font-semibold">Recent email attempts</h2>
            {attemptsResult.data && attemptsResult.data.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {attemptsResult.data.map((attempt) => (
                  <li className="rounded-lg bg-zinc-50 p-3 text-sm" key={attempt.id}>
                    <p>
                      {attempt.recipient_email} · {attempt.status}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {attempt.template_type} · {attempt.provider} ·{" "}
                      {attempt.error_code ?? "no error"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-zinc-600">No email attempts logged.</p>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
