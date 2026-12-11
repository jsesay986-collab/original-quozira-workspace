import "server-only";

import type { Expense, FinanceClient, Payment } from "./data";
import { excelSafeCsv } from "@/lib/csv";

export function paymentsCsv(
  payments: Payment[],
  clients: FinanceClient[],
  from: string,
  through: string,
  includeVoided: boolean,
  includeDeleted: boolean,
  softDeleteEnabled: boolean
) {
  const clientNames = new Map(
    clients.map((client) => [client.client_id, client.company_name])
  );
  const visible = payments.filter((payment) => {
    if (
      softDeleteEnabled &&
      payment.deleted_at !== null &&
      !includeDeleted
    ) return false;
    if (payment.status === "void" && !includeVoided) return false;
    return true;
  });

  return excelSafeCsv([
    [
      "id",
      "received_on",
      "client",
      "amount",
      "currency",
      "method",
      "reference",
      "invoice_reference",
      "note",
      "status",
      "void_reason",
      "voided_by",
      "voided_at",
      "counts_in_totals",
      ...(softDeleteEnabled
        ? ["deleted_at", "deleted_by", "deletion_reason"]
        : []),
      "counts_in_export",
      "range_from",
      "range_through",
    ],
    ...visible.map((payment) => [
      payment.id,
      payment.received_on,
      clientNames.get(payment.client_id) ?? "",
      payment.amount.toFixed(2),
      payment.currency,
      payment.method,
      payment.reference,
      payment.invoice_reference,
      payment.note,
      payment.status,
      payment.void_reason,
      payment.voided_by,
      payment.voided_at,
      payment.status === "active",
      ...(softDeleteEnabled
        ? [payment.deleted_at, payment.deleted_by, payment.deletion_reason]
        : []),
      !softDeleteEnabled || payment.deleted_at === null,
      from,
      through,
    ]),
  ]);
}

export function expensesCsv(
  expenses: Expense[],
  categories: Array<{ id: string; name: string }>,
  clients: FinanceClient[],
  from: string,
  through: string,
  includeVoided: boolean,
  includeDeleted: boolean,
  softDeleteEnabled: boolean
) {
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name])
  );
  const clientNames = new Map(
    clients.map((client) => [client.client_id, client.company_name])
  );
  const visible = expenses.filter((expense) => {
    if (
      softDeleteEnabled &&
      expense.deleted_at !== null &&
      !includeDeleted
    ) return false;
    if (expense.status === "void" && !includeVoided) return false;
    return true;
  });

  return excelSafeCsv([
    [
      "id",
      "expense_date",
      "amount",
      "currency",
      "category",
      "payee",
      "paid_by",
      "client",
      "note",
      "status",
      "void_reason",
      "voided_by",
      "voided_at",
      "counts_in_totals",
      ...(softDeleteEnabled
        ? ["deleted_at", "deleted_by", "deletion_reason"]
        : []),
      "counts_in_export",
      "range_from",
      "range_through",
    ],
    ...visible.map((expense) => [
      expense.id,
      expense.expense_date,
      expense.amount.toFixed(2),
      expense.currency,
      categoryNames.get(expense.category_id) ?? "",
      expense.payee,
      expense.paid_by,
      expense.client_id ? (clientNames.get(expense.client_id) ?? "") : "",
      expense.note,
      expense.status,
      expense.void_reason,
      expense.voided_by,
      expense.voided_at,
      expense.status === "active",
      ...(softDeleteEnabled
        ? [expense.deleted_at, expense.deleted_by, expense.deletion_reason]
        : []),
      !softDeleteEnabled || expense.deleted_at === null,
      from,
      through,
    ]),
  ]);
}

export function categoriesCsv(
  categories: Array<{
    id: string;
    name: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
  }>
) {
  return excelSafeCsv([
    ["id", "name", "is_active", "created_at", "updated_at"],
    ...categories.map((category) => [
      category.id,
      category.name,
      category.is_active,
      category.created_at,
      category.updated_at,
    ]),
  ]);
}
