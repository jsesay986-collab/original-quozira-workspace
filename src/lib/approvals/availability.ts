import "server-only";

export function isApprovalsEnabled(): boolean {
  return process.env.APPROVALS_ENABLED !== "false";
}
