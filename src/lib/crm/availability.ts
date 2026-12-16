import "server-only";

export function isCrmEnabled(): boolean {
  return process.env.CRM_ENABLED !== "false";
}
