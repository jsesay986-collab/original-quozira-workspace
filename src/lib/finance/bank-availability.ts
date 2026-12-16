import "server-only";

export function isBankAccountsEnabled(): boolean {
  return process.env.BANK_ACCOUNTS_ENABLED !== "false";
}
