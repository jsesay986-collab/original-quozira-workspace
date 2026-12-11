"use server";

import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signOutWorkspaceUser() {
  await requireActiveProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }

  redirect("/login");
}
