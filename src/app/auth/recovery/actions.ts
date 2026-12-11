"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function exchangeRecoveryCode(formData: FormData) {
  const parsed = z.string().min(1).max(2048).safeParse(formData.get("code"));
  if (!parsed.success) redirect("/auth/link-error");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(parsed.data);
  if (error) redirect("/auth/link-error");

  redirect("/reset-password");
}
