import { z } from "zod";

export const documentLineSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Enter a line description.")
    .max(2000, "Line descriptions must be 2,000 characters or fewer."),
  quantity: z.number().positive("Quantity must be greater than zero."),
  unitPrice: z.number().nonnegative("Unit price cannot be negative."),
});

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateDocumentTotals(
  lines: readonly z.infer<typeof documentLineSchema>[],
  taxPercent: number
) {
  const subtotal = roundMoney(
    lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPrice,
      0
    )
  );
  const taxTotal = roundMoney(subtotal * (taxPercent / 100));
  return {
    subtotal,
    taxTotal,
    total: roundMoney(subtotal + taxTotal),
  };
}
