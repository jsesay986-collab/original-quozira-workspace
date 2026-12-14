import { z } from "zod";
import type {
  PurchaseRequestStatus,
  PurchaseUrgency,
  SupplierBillStatus,
  SupplierPaymentMethod,
  SupplierStatus,
} from "@/lib/supabase/database.types";

export const requestStatusLabels: Record<PurchaseRequestStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  pending_manager: "Pending manager",
  pending_finance: "Pending finance",
  approved: "Approved",
  rejected: "Rejected",
  ordered: "Ordered",
  received: "Received",
  closed: "Closed",
};

export const requestUrgencyLabels: Record<PurchaseUrgency, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const billStatusLabels: Record<SupplierBillStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending approval",
  approved: "Approved",
  partially_paid: "Partially paid",
  paid: "Paid",
  void: "Void",
};

export const paymentMethodLabels: Record<SupplierPaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  card: "Card",
  mobile_money: "Mobile money",
  cash: "Cash",
  cheque: "Cheque",
  other: "Other",
};

export const supplierStatusLabels: Record<SupplierStatus, string> = {
  active: "Active",
  inactive: "Inactive",
};

export function canManagePurchasing(role: string): boolean {
  return role === "super_admin" || role === "admin" || role === "manager";
}

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

const optionalUuid = z
  .string()
  .trim()
  .uuid()
  .or(z.literal(""))
  .transform((value) => (value === "" ? null : value));

const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a three-letter currency code.");

const dateValue = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");

export const supplierSchema = z.object({
  name: z.string().trim().min(1).max(200),
  contact_name: nullableText(200),
  email: nullableText(320),
  phone: nullableText(60),
  website: nullableText(500),
  country: nullableText(120),
  currency: currencyCode.default("USD"),
  payment_terms: nullableText(500),
  notes: nullableText(8000),
});

export const supplierUpdateSchema = supplierSchema.extend({
  id: z.uuid(),
  status: z.enum(["active", "inactive"]),
});

export const supplierPaymentDetailsSchema = z
  .object({
    supplier_id: z.uuid(),
    bank_name: nullableText(200),
    account_name: nullableText(200),
    account_number: nullableText(100),
    iban: nullableText(100),
    swift_bic: nullableText(20),
    notes: nullableText(2000),
  })
  .refine(
    (value) =>
      value.bank_name !== null ||
      value.account_name !== null ||
      value.account_number !== null ||
      value.iban !== null,
    { message: "Enter at least one bank detail." }
  );

export const purchaseRequestSchema = z.object({
  description: z.string().trim().min(1).max(2000),
  quantity: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter a quantity up to two decimals.")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : Number(value))),
  estimated_cost: z
    .string()
    .trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount up to two decimals.")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : Number(value))),
  currency: currencyCode.default("USD"),
  business_reason: z.string().trim().min(1).max(2000),
  urgency: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  department: nullableText(120),
  preferred_supplier_id: optionalUuid,
});

export const requestDecisionSchema = z.object({
  id: z.uuid(),
  status: z.enum([
    "pending_manager",
    "pending_finance",
    "approved",
    "rejected",
    "ordered",
    "received",
    "closed",
  ]),
  decision_note: nullableText(2000),
});

export const billSchema = z
  .object({
    supplier_id: z.uuid(),
    bill_reference: z.string().trim().min(1).max(100),
    purchase_request_id: optionalUuid,
    category: nullableText(120),
    amount: z
      .string()
      .trim()
      .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount up to two decimals."),
    currency: currencyCode.default("USD"),
    issue_date: dateValue,
    due_date: dateValue,
    notes: nullableText(8000),
  })
  .refine((value) => value.due_date >= value.issue_date, {
    message: "Due date cannot be before the issue date.",
    path: ["due_date"],
  });

export const billStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["pending_approval", "approved", "void"]),
});

export const supplierPaymentSchema = z.object({
  supplier_id: z.uuid(),
  bill_id: optionalUuid,
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount up to two decimals."),
  currency: currencyCode.default("USD"),
  paid_on: dateValue,
  method: z.enum([
    "bank_transfer",
    "card",
    "mobile_money",
    "cash",
    "cheque",
    "other",
  ]),
  reference: nullableText(300),
  notes: nullableText(2000),
});
