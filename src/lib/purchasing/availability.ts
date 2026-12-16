import "server-only";

export function isPurchasingEnabled(): boolean {
  return process.env.PURCHASING_ENABLED !== "false";
}
