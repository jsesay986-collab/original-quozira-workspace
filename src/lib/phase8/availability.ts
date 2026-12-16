import "server-only";

export function isPhase8Enabled(): boolean {
  return process.env.PHASE8_ENABLED !== "false";
}
