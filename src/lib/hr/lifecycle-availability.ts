import "server-only";

export function isHrLifecycleEnabled(): boolean {
  return process.env.HR_LIFECYCLE_ENABLED !== "false";
}
