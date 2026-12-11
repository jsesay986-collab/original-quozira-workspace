import "server-only";

export function areInvoicePaymentProofsEnabled(): boolean {
  return process.env.INVOICE_PAYMENT_PROOFS_ENABLED === "true";
}
