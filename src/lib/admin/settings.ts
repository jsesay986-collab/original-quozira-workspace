import "server-only";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";

const emailAddress = z
  .string()
  .trim()
  .max(254, "Email addresses must be 254 characters or fewer.")
  .refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "Enter a valid email address or leave this field empty."
  );

const companyProfileSchema = z.object({
  companyName: z.string().trim().max(120),
  legalName: z.string().trim().max(160),
  billingEmail: emailAddress,
  phone: z.string().trim().max(40),
  address: z.string().trim().max(500),
});

const supportSchema = z.object({
  supportHours: z.string().trim().max(300),
  supportEmail: emailAddress,
  financeEmail: emailAddress,
});

const invoiceDefaultsSchema = z.object({
  currency: z.literal("USD"),
  invoicePrefix: z.string().trim().max(20),
  paymentTermsDays: z
    .string()
    .trim()
    .regex(/^(?:|[1-9]\d{0,2})$/, "Enter a whole number from 1 to 365.")
    .refine(
      (value) => value === "" || Number(value) <= 365,
      "Enter a whole number from 1 to 365."
    ),
});

export const workspaceSettingsSchema = companyProfileSchema
  .extend(supportSchema.shape)
  .extend(invoiceDefaultsSchema.shape);

export type WorkspaceSettings = z.infer<typeof workspaceSettingsSchema>;

export const defaultWorkspaceSettings: WorkspaceSettings = {
  companyName: "",
  legalName: "",
  billingEmail: "",
  phone: "",
  address: "",
  supportHours: "",
  supportEmail: "",
  financeEmail: "",
  currency: "USD",
  invoicePrefix: "",
  paymentTermsDays: "",
};

const settingKeys = ["company_profile", "support", "invoice_defaults"] as const;
type WorkspaceSettingKey = (typeof settingKeys)[number];
type WorkspaceSettingRow = {
  key: string;
  value: Json;
};

function parseStoredSetting<TSchema extends z.ZodType>(
  schema: TSchema,
  value: Json,
  key: WorkspaceSettingKey
): z.infer<TSchema> {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    throw new Error(
      `The saved "${key}" workspace setting has an invalid format. Contact an administrator before changing settings.`
    );
  }

  return parsed.data;
}

export function parseWorkspaceSettings(
  rows: WorkspaceSettingRow[]
): WorkspaceSettings {
  const settings = { ...defaultWorkspaceSettings };

  for (const row of rows) {
    if (row.key === "company_profile") {
      Object.assign(
        settings,
        parseStoredSetting(companyProfileSchema, row.value, row.key)
      );
    } else if (row.key === "support") {
      Object.assign(settings, parseStoredSetting(supportSchema, row.value, row.key));
    } else if (row.key === "invoice_defaults") {
      Object.assign(
        settings,
        parseStoredSetting(invoiceDefaultsSchema, row.value, row.key)
      );
    }
  }

  return workspaceSettingsSchema.parse(settings);
}

export async function getWorkspaceSettings(
  supabase: SupabaseClient<Database>
): Promise<WorkspaceSettings> {
  const { data, error } = await supabase
    .from("workspace_settings")
    .select("key, value")
    .in("key", settingKeys);

  if (error) {
    throw error;
  }

  return parseWorkspaceSettings(data);
}

export function toWorkspaceSettingRows(
  settings: WorkspaceSettings,
  updatedBy: string
): Database["public"]["Tables"]["workspace_settings"]["Insert"][] {
  return [
    {
      key: "company_profile",
      value: {
        companyName: settings.companyName,
        legalName: settings.legalName,
        billingEmail: settings.billingEmail,
        phone: settings.phone,
        address: settings.address,
      },
      updated_by: updatedBy,
    },
    {
      key: "support",
      value: {
        supportHours: settings.supportHours,
        supportEmail: settings.supportEmail,
        financeEmail: settings.financeEmail,
      },
      updated_by: updatedBy,
    },
    {
      key: "invoice_defaults",
      value: {
        currency: settings.currency,
        invoicePrefix: settings.invoicePrefix,
        paymentTermsDays: settings.paymentTermsDays,
      },
      updated_by: updatedBy,
    },
  ];
}
