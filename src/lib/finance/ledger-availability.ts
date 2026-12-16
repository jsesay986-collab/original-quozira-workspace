import "server-only";

export function isLedgerEnabled(): boolean {
  return process.env.LEDGER_ENABLED !== "false";
}
