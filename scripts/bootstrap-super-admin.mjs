import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const configuredEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

if (!supabaseUrl || !secretKey || !configuredEmail) {
  throw new Error(
    "Missing SUPABASE_URL, SUPABASE_SECRET_KEY, or SUPER_ADMIN_EMAIL in .env.local."
  );
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
});

async function findAuthUserByEmail(email) {
  const perPage = 1000;

  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      throw new Error(`Could not list Auth users: ${error.message}`);
    }

    const matches = data.users.filter(
      (user) => user.email?.trim().toLowerCase() === email
    );

    if (matches.length > 1) {
      throw new Error("More than one Auth user matched SUPER_ADMIN_EMAIL.");
    }

    if (matches.length === 1) {
      return matches[0];
    }

    if (data.users.length < perPage) {
      return null;
    }
  }
}

async function bootstrapSuperAdmin() {
  const user = await findAuthUserByEmail(configuredEmail);

  if (!user) {
    throw new Error(
      "No existing Supabase Auth user matches SUPER_ADMIN_EMAIL. No account was created."
    );
  }

  if (!user.email_confirmed_at) {
    throw new Error(
      "The existing Auth user's email is not confirmed. No profile or role was created."
    );
  }

  const { data: existingAdmins, error: adminsError } = await supabase
    .from("profiles")
    .select("id")
    .eq("role", "super_admin")
    .limit(1);

  if (adminsError) {
    throw new Error(`Could not check existing super admins: ${adminsError.message}`);
  }

  if (existingAdmins.length > 0) {
    throw new Error(
      "A super_admin profile already exists. This one-time bootstrap will not run."
    );
  }

  const { data: existingProfile, error: profileLookupError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (profileLookupError) {
    throw new Error(`Could not check the existing profile: ${profileLookupError.message}`);
  }

  if (existingProfile) {
    throw new Error(
      "The Auth user already has a Workspace profile. The bootstrap will not change its role."
    );
  }

  const { error: insertError } = await supabase.from("profiles").insert({
    id: user.id,
    email: user.email,
    role: "super_admin",
    status: "active",
  });

  if (insertError) {
    throw new Error(`Could not create the Super Administrator profile: ${insertError.message}`);
  }

  const { error: auditError } = await supabase.from("audit_logs").insert({
    actor_id: null,
    action: "auth.super_admin_bootstrapped",
    entity_type: "profile",
    entity_id: user.id,
    new_data: {
      email: user.email,
      role: "super_admin",
      status: "active",
    },
  });

  if (auditError) {
    throw new Error(
      `The profile was created, but its audit event could not be written. Do not rerun this one-time script; resolve the audit issue first. Details: ${auditError.message}`
    );
  }

  console.log("The existing confirmed Auth user now has an active Super Administrator profile.");
}

bootstrapSuperAdmin().catch((error) => {
  const message =
    error instanceof Error ? error.message : "An unexpected bootstrap error occurred.";
  console.error(`Super Administrator bootstrap failed: ${message}`);
  process.exitCode = 1;
});
