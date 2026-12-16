import "server-only";

export function isPhase7Enabled(): boolean {
  return process.env.PHASE7_ENABLED !== "false";
}
