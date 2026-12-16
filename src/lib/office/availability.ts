import "server-only";

export function isOfficeAdminEnabled(): boolean {
  return process.env.OFFICE_ADMIN_ENABLED !== "false";
}
