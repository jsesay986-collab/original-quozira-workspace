import "server-only";

export function isPhase4Enabled(): boolean {
  return process.env.PHASE4_ENABLED !== "false";
}
