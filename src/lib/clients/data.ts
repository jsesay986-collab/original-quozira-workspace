import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ClientCompanyStatus } from "@/lib/supabase/database.types";

export type ClientCompanyExportRow = {
  id: string;
  company_name: string;
  legal_name: string | null;
  billing_email: string | null;
  billing_address: string | null;
  country: string | null;
  industry: string | null;
  status: ClientCompanyStatus;
  account_manager_id: string | null;
  created_at: string;
  updated_at: string;
};

export const clientStatuses: ClientCompanyStatus[] = [
  "lead",
  "active",
  "paused",
  "ended",
];

export function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function getClientCompanyById(
  supabase: SupabaseClient<Database>,
  clientId: string
) {
  const { data, error } = await supabase
    .from("clients")
    .select(
      "id, company_name, legal_name, billing_email, billing_address, country, industry, created_at, updated_at"
    )
    .eq("id", clientId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function getClientStaffDetails(
  supabase: SupabaseClient<Database>,
  clientId: string
) {
  const { data, error } = await supabase
    .from("client_staff_details")
    .select("client_id, status, account_manager_id")
    .eq("client_id", clientId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function getClientCompanyPage(
  supabase: SupabaseClient<Database>,
  {
    search,
    status,
    from,
    to,
  }: {
    search: string;
    status?: ClientCompanyStatus;
    from: number;
    to: number;
  }
) {
  let query = supabase
    .from("clients")
    .select(
      "id, company_name, legal_name, billing_email, country, industry, client_staff_details!inner(status, account_manager_id)",
      { count: "exact" }
    )
    .order("company_name", { ascending: true })
    .range(from, to);

  if (search) {
    query = query.ilike("company_name", `%${escapeLikePattern(search)}%`);
  }

  if (status) {
    query = query.eq("client_staff_details.status", status);
  }

  const { data, error, count } = await query;

  if (error) {
    throw error;
  }

  if (count === null) {
    throw new Error("Supabase returned no count for the client company list.");
  }

  return { data, count };
}

export async function getAllClientCompaniesForExport(
  supabase: SupabaseClient<Database>
): Promise<ClientCompanyExportRow[]> {
  const pageSize = 500;
  const companies: ClientCompanyExportRow[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("clients")
      .select(
        "id, company_name, legal_name, billing_email, billing_address, country, industry, created_at, updated_at, client_staff_details!inner(status, account_manager_id)"
      )
      .order("company_name", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw error;
    }

    companies.push(
      ...data.map((company) => ({
        id: company.id,
        company_name: company.company_name,
        legal_name: company.legal_name,
        billing_email: company.billing_email,
        billing_address: company.billing_address,
        country: company.country,
        industry: company.industry,
        status: company.client_staff_details.status,
        account_manager_id: company.client_staff_details.account_manager_id,
        created_at: company.created_at,
        updated_at: company.updated_at,
      }))
    );

    if (data.length < pageSize) {
      return companies;
    }
  }
}
