import "server-only";

export function isRecurringInvoicesEnabled(): boolean {
  return process.env.RECURRING_INVOICES_ENABLED === "true";
}
