import "server-only";

import type { Database } from "@/lib/supabase/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";

type FinanceTables = Database["public"]["Tables"];
export type Payment = FinanceTables["payments_received"]["Row"];
export type Expense = FinanceTables["expenses"]["Row"];
export type ExpenseCategory = FinanceTables["expense_categories"]["Row"];
export type FinanceReceipt = FinanceTables["finance_receipts"]["Row"];
export type BankAccount = FinanceTables["bank_accounts"]["Row"];
export type BankTransaction = FinanceTables["bank_transactions"]["Row"];
export type ArAgingRow = Database["public"]["Functions"]["finance_ar_aging"]["Returns"][number];
export type FinanceClient = {
  client_id: string;
  company_name: string;
};

const pageSize = 500;

export async function getFinanceClients(
  supabase: SupabaseClient<Database>
): Promise<FinanceClient[]> {
  const { data, error } = await supabase.rpc("list_finance_clients");

  if (error) {
    throw error;
  }

  return data;
}

export async function getExpenseCategories(
  supabase: SupabaseClient<Database>
): Promise<ExpenseCategory[]> {
  const { data, error } = await supabase
    .from("expense_categories")
    .select("*")
    .order("name");

  if (error) {
    throw error;
  }

  return data;
}

export async function getPayments(
  supabase: SupabaseClient<Database>,
  from?: string,
  through?: string
): Promise<Payment[]> {
  const rows: Payment[] = [];

  for (let offset = 0; ; offset += pageSize) {
    let query = supabase
      .from("payments_received")
      .select("*")
      .order("received_on", { ascending: false })
      .order("id", { ascending: false });

    if (from) {
      query = query.gte("received_on", from);
    }

    if (through) {
      query = query.lte("received_on", through);
    }

    const { data, error } = await query.range(offset, offset + pageSize - 1);

    if (error) {
      throw error;
    }

    rows.push(...data);
    if (data.length < pageSize) {
      return rows;
    }
  }
}

export async function getExpenses(
  supabase: SupabaseClient<Database>,
  from?: string,
  through?: string
): Promise<Expense[]> {
  const rows: Expense[] = [];

  for (let offset = 0; ; offset += pageSize) {
    let query = supabase
      .from("expenses")
      .select("*")
      .order("expense_date", { ascending: false })
      .order("id", { ascending: false });

    if (from) {
      query = query.gte("expense_date", from);
    }

    if (through) {
      query = query.lte("expense_date", through);
    }

    const { data, error } = await query.range(offset, offset + pageSize - 1);

    if (error) {
      throw error;
    }

    rows.push(...data);
    if (data.length < pageSize) {
      return rows;
    }
  }
}

export async function getReceipts(
  supabase: SupabaseClient<Database>
): Promise<FinanceReceipt[]> {
  const rows: FinanceReceipt[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("finance_receipts")
      .select("*")
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw error;
    }

    rows.push(...data);
    if (data.length < pageSize) {
      return rows;
    }
  }
}

export async function getBankAccounts(
  supabase: SupabaseClient<Database>
): Promise<BankAccount[]> {
  const { data, error } = await supabase
    .from("bank_accounts")
    .select("*")
    .order("name");

  if (error) {
    throw error;
  }

  return data;
}

export async function getBankTransactions(
  supabase: SupabaseClient<Database>
): Promise<BankTransaction[]> {
  const rows: BankTransaction[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("bank_transactions")
      .select("*")
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw error;
    }

    rows.push(...data);
    if (data.length < pageSize) {
      return rows;
    }
  }
}

export async function getMatchableInvoices(
  supabase: SupabaseClient<Database>
): Promise<{ id: string; invoice_number: string; client_id: string; balance_due: number; currency: string }[]> {
  const { data, error } = await supabase
    .from("invoices")
    .select("id, invoice_number, client_id, balance_due, currency")
    .in("status", ["sent", "partial"])
    .gt("balance_due", 0)
    .order("due_date", { ascending: true });

  if (error) {
    throw error;
  }

  return data;
}

export async function getArAging(
  supabase: SupabaseClient<Database>,
  asOfDate?: string
): Promise<ArAgingRow[]> {
  const { data, error } = await supabase.rpc("finance_ar_aging", {
    as_of_date: asOfDate ?? new Date().toISOString().slice(0, 10),
  });

  if (error) {
    throw error;
  }

  return data;
}

export function getMonthRange(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);

  if (!match) {
    throw new Error("The requested finance month is invalid.");
  }

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);

  if (monthNumber < 1 || monthNumber > 12) {
    throw new Error("The requested finance month is invalid.");
  }

  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    from: `${match[1]}-${match[2]}-01`,
    through: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

