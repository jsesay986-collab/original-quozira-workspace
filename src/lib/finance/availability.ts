import "server-only";

export function isFinanceSoftDeleteEnabled(): boolean {
  return process.env.FINANCE_SOFT_DELETE_ENABLED === "true";
}
