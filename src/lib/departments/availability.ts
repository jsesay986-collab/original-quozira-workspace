import "server-only";

export function isDepartmentsEnabled(): boolean {
  return process.env.DEPARTMENTS_ENABLED === "true";
}
