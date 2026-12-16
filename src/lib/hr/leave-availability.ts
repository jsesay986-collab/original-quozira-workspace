import "server-only";

export function isHrLeaveEnabled(): boolean {
  return process.env.HR_LEAVE_ENABLED !== "false";
}
