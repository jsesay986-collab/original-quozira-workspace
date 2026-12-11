import "server-only";

export function getSupabaseServerConfig() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing Supabase URL or publishable key. Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or their NEXT_PUBLIC_ equivalents."
    );
  }

  return { url, publishableKey };
}
