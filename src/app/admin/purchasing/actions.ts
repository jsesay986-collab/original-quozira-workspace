"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { isPurchasingEnabled } from "@/lib/purchasing/availability";
import {
  billSchema,
  billStatusSchema,
  canManagePurchasing,
  purchaseRequestSchema,
  requestDecisionSchema,
  supplierPaymentSchema,
  supplierPaymentDetailsSchema,
  supplierSchema,
  supplierUpdateSchema,
} from "@/lib/purchasing/admin";
import { formString } from "@/lib/finance/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const REQUESTS_PATH = "/admin/purchasing";
const BILLS_PATH = "/admin/purchasing/bills";
const SUPPLIERS_PATH = "/admin/purchasing/suppliers";

function returnTo(
  path: string,
  message: string,
  kind: "success" | "error"
): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${path}?${query.toString()}`);
}

async function requirePurchasingAccess(path: string, requireManager = false) {
  if (!isPurchasingEnabled()) {
    returnTo(
      path,
      "Purchasing features are disabled until their database migration is applied and verified.",
      "error"
    );
  }
  const profile = await requireStaffProfile();
  if (requireManager && !canManagePurchasing(profile.role)) {
    returnTo(path, "Only managers and admins can perform this action.", "error");
  }
  const supabase = await createSupabaseServerClient();
  return { profile, supabase };
}

export async function createPurchaseRequest(formData: FormData) {
  const { profile, supabase } = await requirePurchasingAccess(REQUESTS_PATH);
  const parsed = purchaseRequestSchema.safeParse({
    description: formString(formData, "description"),
    quantity: formString(formData, "quantity"),
    estimated_cost: formString(formData, "estimated_cost"),
    currency: formString(formData, "currency"),
    business_reason: formString(formData, "business_reason"),
    urgency: formString(formData, "urgency"),
    department: formString(formData, "department"),
    preferred_supplier_id: formString(formData, "preferred_supplier_id"),
  });

  if (!parsed.success) {
    returnTo(
      REQUESTS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid purchase request.",
      "error"
    );
  }

  const { data: requestNumber, error: numberError } = await supabase.rpc(
    "next_purchase_request_number"
  );
  if (numberError || !requestNumber) {
    returnTo(
      REQUESTS_PATH,
      numberError?.message ?? "Could not allocate a request number.",
      "error"
    );
  }

  const submit = formString(formData, "submit") === "on";

  const { error } = await supabase.from("purchase_requests").insert({
    request_number: requestNumber,
    requester_id: profile.id,
    description: parsed.data.description,
    quantity: parsed.data.quantity,
    estimated_cost: parsed.data.estimated_cost,
    currency: parsed.data.currency,
    business_reason: parsed.data.business_reason,
    urgency: parsed.data.urgency,
    department: parsed.data.department,
    preferred_supplier_id: parsed.data.preferred_supplier_id,
    status: submit ? "submitted" : "draft",
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) returnTo(REQUESTS_PATH, error.message, "error");

  revalidatePath(REQUESTS_PATH);
  returnTo(
    REQUESTS_PATH,
    submit ? "Purchase request submitted." : "Purchase request saved as draft.",
    "success"
  );
}

export async function submitPurchaseRequest(formData: FormData) {
  const { supabase } = await requirePurchasingAccess(REQUESTS_PATH);
  const id = formString(formData, "id");
  if (!id) returnTo(REQUESTS_PATH, "Missing request id.", "error");

  const { error } = await supabase
    .from("purchase_requests")
    .update({ status: "submitted" })
    .eq("id", id)
    .eq("status", "draft");

  if (error) returnTo(REQUESTS_PATH, error.message, "error");

  revalidatePath(REQUESTS_PATH);
  returnTo(REQUESTS_PATH, "Purchase request submitted.", "success");
}

export async function decidePurchaseRequest(formData: FormData) {
  const { supabase } = await requirePurchasingAccess(REQUESTS_PATH, true);
  const parsed = requestDecisionSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
    decision_note: formString(formData, "decision_note"),
  });

  if (!parsed.success) {
    returnTo(REQUESTS_PATH, "Invalid request decision.", "error");
  }

  const { error } = await supabase
    .from("purchase_requests")
    .update({
      status: parsed.data.status,
      decision_note: parsed.data.decision_note,
    })
    .eq("id", parsed.data.id);

  if (error) returnTo(REQUESTS_PATH, error.message, "error");

  revalidatePath(REQUESTS_PATH);
  returnTo(REQUESTS_PATH, "Purchase request updated.", "success");
}

export async function createSupplier(formData: FormData) {
  const { profile, supabase } = await requirePurchasingAccess(
    SUPPLIERS_PATH,
    true
  );
  const parsed = supplierSchema.safeParse({
    name: formString(formData, "name"),
    contact_name: formString(formData, "contact_name"),
    email: formString(formData, "email"),
    phone: formString(formData, "phone"),
    website: formString(formData, "website"),
    country: formString(formData, "country"),
    currency: formString(formData, "currency"),
    payment_terms: formString(formData, "payment_terms"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      SUPPLIERS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid supplier.",
      "error"
    );
  }

  const { error } = await supabase.from("suppliers").insert({
    ...parsed.data,
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) returnTo(SUPPLIERS_PATH, error.message, "error");

  revalidatePath(SUPPLIERS_PATH);
  returnTo(SUPPLIERS_PATH, "Supplier added.", "success");
}

export async function updateSupplier(formData: FormData) {
  const { profile, supabase } = await requirePurchasingAccess(
    SUPPLIERS_PATH,
    true
  );
  const parsed = supplierUpdateSchema.safeParse({
    id: formString(formData, "id"),
    name: formString(formData, "name"),
    contact_name: formString(formData, "contact_name"),
    email: formString(formData, "email"),
    phone: formString(formData, "phone"),
    website: formString(formData, "website"),
    country: formString(formData, "country"),
    currency: formString(formData, "currency"),
    payment_terms: formString(formData, "payment_terms"),
    status: formString(formData, "status"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      SUPPLIERS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid supplier.",
      "error"
    );
  }

  const { id, ...fields } = parsed.data;
  const { error } = await supabase
    .from("suppliers")
    .update({ ...fields, updated_by: profile.id })
    .eq("id", id);

  if (error) returnTo(SUPPLIERS_PATH, error.message, "error");

  revalidatePath(SUPPLIERS_PATH);
  returnTo(SUPPLIERS_PATH, "Supplier updated.", "success");
}

export async function saveSupplierPaymentDetails(formData: FormData) {
  const { profile } = await requirePurchasingAccess(SUPPLIERS_PATH);
  if (!(await userHasFinanceAccess(profile, "full"))) {
    returnTo(
      SUPPLIERS_PATH,
      "Full finance access is required to edit supplier bank details.",
      "error"
    );
  }
  const parsed = supplierPaymentDetailsSchema.safeParse({
    supplier_id: formString(formData, "supplier_id"),
    bank_name: formString(formData, "bank_name"),
    account_name: formString(formData, "account_name"),
    account_number: formString(formData, "account_number"),
    iban: formString(formData, "iban"),
    swift_bic: formString(formData, "swift_bic"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      SUPPLIERS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid bank details.",
      "error"
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("supplier_payment_details")
    .upsert({
      supplier_id: parsed.data.supplier_id,
      bank_name: parsed.data.bank_name,
      account_name: parsed.data.account_name,
      account_number: parsed.data.account_number,
      iban: parsed.data.iban,
      swift_bic: parsed.data.swift_bic,
      notes: parsed.data.notes,
      updated_by: profile.id,
    });

  if (error) returnTo(SUPPLIERS_PATH, error.message, "error");

  revalidatePath(SUPPLIERS_PATH);
  returnTo(SUPPLIERS_PATH, "Bank details saved.", "success");
}

export async function createSupplierBill(formData: FormData) {
  const { profile, supabase } = await requirePurchasingAccess(
    BILLS_PATH,
    true
  );
  const parsed = billSchema.safeParse({
    supplier_id: formString(formData, "supplier_id"),
    bill_reference: formString(formData, "bill_reference"),
    purchase_request_id: formString(formData, "purchase_request_id"),
    category: formString(formData, "category"),
    amount: formString(formData, "amount"),
    currency: formString(formData, "currency"),
    issue_date: formString(formData, "issue_date"),
    due_date: formString(formData, "due_date"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      BILLS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid supplier bill.",
      "error"
    );
  }

  const { error } = await supabase.from("supplier_bills").insert({
    ...parsed.data,
    amount: Number(parsed.data.amount),
    status: "draft",
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) returnTo(BILLS_PATH, error.message, "error");

  revalidatePath(BILLS_PATH);
  returnTo(BILLS_PATH, "Supplier bill recorded.", "success");
}

export async function updateSupplierBillStatus(formData: FormData) {
  const { supabase } = await requirePurchasingAccess(BILLS_PATH, true);
  const parsed = billStatusSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
  });

  if (!parsed.success) {
    returnTo(BILLS_PATH, "Invalid bill update.", "error");
  }

  const { error } = await supabase
    .from("supplier_bills")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id);

  if (error) returnTo(BILLS_PATH, error.message, "error");

  revalidatePath(BILLS_PATH);
  returnTo(BILLS_PATH, "Supplier bill updated.", "success");
}

export async function recordSupplierPayment(formData: FormData) {
  const { profile, supabase } = await requirePurchasingAccess(
    BILLS_PATH,
    true
  );
  const parsed = supplierPaymentSchema.safeParse({
    supplier_id: formString(formData, "supplier_id"),
    bill_id: formString(formData, "bill_id"),
    amount: formString(formData, "amount"),
    currency: formString(formData, "currency"),
    paid_on: formString(formData, "paid_on"),
    method: formString(formData, "method"),
    reference: formString(formData, "reference"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      BILLS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid supplier payment.",
      "error"
    );
  }

  const { data: payment, error } = await supabase
    .from("supplier_payments")
    .insert({
      supplier_id: parsed.data.supplier_id,
      bill_id: parsed.data.bill_id,
      amount: Number(parsed.data.amount),
      currency: parsed.data.currency,
      paid_on: parsed.data.paid_on,
      method: parsed.data.method,
      reference: parsed.data.reference,
      notes: parsed.data.notes,
      recorded_by: profile.id,
      created_by: profile.id,
      updated_by: profile.id,
    })
    .select("id")
    .single();

  if (error || !payment) {
    returnTo(BILLS_PATH, error?.message ?? "Failed to record payment.", "error");
  }

  if (parsed.data.bill_id) {
    const { data: bill, error: billError } = await supabase
      .from("supplier_bills")
      .select("id, amount, amount_paid, status")
      .eq("id", parsed.data.bill_id)
      .single();

    if (billError || !bill) {
      returnTo(BILLS_PATH, billError?.message ?? "Bill not found.", "error");
    }

    if (bill.status !== "approved" && bill.status !== "partially_paid") {
      returnTo(
        BILLS_PATH,
        "Only approved bills can receive payments.",
        "error"
      );
    }

    const newPaid = Math.round((bill.amount_paid + Number(parsed.data.amount)) * 100) / 100;
    const newStatus =
      newPaid >= bill.amount ? "paid" : "partially_paid";

    const { error: updateError } = await supabase
      .from("supplier_bills")
      .update({ amount_paid: newPaid, status: newStatus })
      .eq("id", bill.id);

    if (updateError) returnTo(BILLS_PATH, updateError.message, "error");
  }

  revalidatePath(BILLS_PATH);
  returnTo(BILLS_PATH, "Supplier payment recorded.", "success");
}
