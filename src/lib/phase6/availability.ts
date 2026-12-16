import "server-only";

export function isPhase6Enabled(): boolean {
  return process.env.PHASE6_ENABLED !== "false";
}

