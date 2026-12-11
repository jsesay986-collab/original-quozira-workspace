import "server-only";

export function isStaffWorkTrackingEnabled(): boolean {
  return process.env.STAFF_WORK_TRACKING_ENABLED === "true";
}
