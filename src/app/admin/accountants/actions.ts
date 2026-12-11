"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole } from "@/lib/auth/guards";
import { hashSensitiveIdentifier } from "@/lib/auth/rate-limit";
import { getWorkspaceUrl } from "@/lib/auth/workspace-url";
import { escapeLikePattern } from "@/lib/clients/data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseAuthFlowClient } from "@/lib/supabase/auth-flow";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const emailSchema = z.object({
  email: z.email().trim().max(254).transform((email) => email.toLowerCase()),
});
const accountantProfileIdSchema = z.uuid();

const invitationRequestActions = ["finance.accountant_invitation_requested"];
const authUserPageSize = 1000;
const maxAuthUserPages = 20;

type AuthUserSummary = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
};

export type AccountantInvitationState = {
  errors?: { email?: string };
  message?: string;
  success?: boolean;
};

async function isRateLimited(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  email: string
) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const emailHash = hashSensitiveIdentifier("invitation-email", email);
  const [emailRequests, actorRequests] = await Promise.all([
    adminClient
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .in("action", invitationRequestActions)
      .contains("new_data", { email_hash: emailHash })
      .gte("created_at", since),
    adminClient
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .in("action", invitationRequestActions)
      .eq("actor_id", actorId)
      .gte("created_at", since),
  ]);

  if (emailRequests.error) {
    throw emailRequests.error;
  }
  if (actorRequests.error) {
    throw actorRequests.error;
  }
  if (emailRequests.count === null || actorRequests.count === null) {
    throw new Error("Supabase returned no count for accountant invitation limits.");
  }

  return emailRequests.count >= 5 || actorRequests.count >= 20;
}

async function findAuthUserByEmail(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  email: string
): Promise<AuthUserSummary | null> {
  for (let page = 1; page <= maxAuthUserPages; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: authUserPageSize,
    });

    if (error) {
      throw error;
    }

    const user = data.users.find(
      (candidate) => candidate.email?.toLowerCase() === email
    );
    if (user) {
      return user;
    }
    if (data.users.length < authUserPageSize) {
      return null;
    }
  }

  throw new Error(
    "Could not safely finish the Auth email lookup within the supported page limit."
  );
}

async function getAuthUserById(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  userId: string
) {
  const { data, error } = await adminClient.auth.admin.getUserById(userId);

  if (error) {
    throw error;
  }

  return data.user;
}

async function recordAccountantEvent(
  sessionClient: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  event: {
    actorId: string;
    action: string;
    userId?: string;
    email: string;
    stage?: string;
    reason?: string;
  }
) {
  await recordAuditEvent(
    sessionClient,
    {
      actor_id: event.actorId,
      action: event.action,
      entity_type: "accountant_invitation",
      entity_id: event.userId,
      new_data: {
        email_hash: hashSensitiveIdentifier("invitation-email", event.email),
        role: "accountant",
        ...(event.stage ? { stage: event.stage } : {}),
      },
    },
    adminClient
  );
}

async function sendAccountantLink(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  email: string,
  emailConfirmed: boolean
) {
  const inviteRedirect = new URL("/auth/invite/confirm", getWorkspaceUrl());
  inviteRedirect.searchParams.set("type", "invite");

  if (!emailConfirmed) {
    const { error } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo: inviteRedirect.toString(),
    });

    if (
      !error ||
      (error.code !== "email_exists" && error.code !== "user_already_exists")
    ) {
      return error;
    }
  }

  const magicLinkRedirect = new URL("/auth/invite/confirm", getWorkspaceUrl());
  magicLinkRedirect.searchParams.set("type", "magiclink");
  const authFlowClient = createSupabaseAuthFlowClient();
  const { error } = await authFlowClient.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: magicLinkRedirect.toString(),
      shouldCreateUser: false,
    },
  });

  return error;
}

async function hasPendingProvisionRequest(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  userId: string
) {
  const { data, error } = await adminClient
    .from("audit_logs")
    .select("id")
    .eq("action", "finance.accountant_profile_provision_requested")
    .eq("entity_id", userId)
    .contains("new_data", { role: "accountant" })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data !== null;
}

async function recordProvisionRequest(
  sessionClient: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  userId: string,
  email: string
) {
  await recordAuditEvent(
    sessionClient,
    {
      actor_id: actorId,
      action: "finance.accountant_profile_provision_requested",
      entity_type: "profile",
      entity_id: userId,
      new_data: {
        email_hash: hashSensitiveIdentifier("invitation-email", email),
        role: "accountant",
      },
    },
    adminClient
  );
}

async function recordProvisionFailure(
  sessionClient: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  userId: string | undefined,
  email: string,
  stage: string,
  reason: string
) {
  await recordAccountantEvent(sessionClient, adminClient, {
    actorId,
    action: "finance.accountant_invitation_failed",
    userId,
    email,
    stage,
    reason,
  });
}

async function assignAccountantRole(
  sessionClient: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  userId: string,
  email: string
) {
  const { error } = await sessionClient.rpc("change_staff_role", {
    target_user_id: userId,
    target_role: "accountant",
  });

  if (error) {
    await recordProvisionFailure(
      sessionClient,
      adminClient,
      actorId,
      userId,
      email,
      "role_assignment",
      error.code ?? "staff_role_change_failed"
    );
    return false;
  }

  await recordAccountantEvent(sessionClient, adminClient, {
    actorId,
    action: "finance.accountant_invited",
    userId,
    email,
  });

  return true;
}

async function sendLinkAndFinish(
  sessionClient: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  user: AuthUserSummary,
  email: string
) {
  const error = await sendAccountantLink(
    adminClient,
    email,
    Boolean(user.email_confirmed_at)
  );

  if (error) {
    await recordProvisionFailure(
      sessionClient,
      adminClient,
      actorId,
      user.id,
      email,
      "email_delivery",
      error.code ?? "accountant_email_link_failed"
    );
    return {
      message:
        "The accountant profile is prepared but the email link could not be sent. The account remains invited and cannot access Finance yet. Submit the same email again to retry safely.",
    };
  }

  await recordAccountantEvent(sessionClient, adminClient, {
    actorId,
    action: "finance.accountant_invitation_sent",
    userId: user.id,
    email,
  });
  revalidatePath("/admin/accountants");

  return {
    message:
      "The accountant invitation link was sent. The account can access Finance only after accepting the link and completing MFA.",
    success: true,
  };
}

export async function provisionAccountant(
  _previousState: AccountantInvitationState,
  formData: FormData
): Promise<AccountantInvitationState> {
  const actor = await requireRole(["super_admin"]);
  const parsed = emailSchema.safeParse({ email: formData.get("email") });

  if (!parsed.success) {
    return {
      errors: {
        email:
          parsed.error.issues.find((issue) => issue.path[0] === "email")
            ?.message ?? "Enter a valid email address.",
      },
    };
  }

  const email = parsed.data.email;
  const sessionClient = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  if (await isRateLimited(adminClient, actor.id, email)) {
    return {
      message: "Invitation limit reached. Wait before trying again.",
    };
  }

  await recordAccountantEvent(sessionClient, adminClient, {
    actorId: actor.id,
    action: "finance.accountant_invitation_requested",
    email,
  });

  const { data: existingProfile, error: profileLookupError } = await adminClient
    .from("profiles")
    .select("id, email, role, status")
    .ilike("email", escapeLikePattern(email))
    .maybeSingle();

  if (profileLookupError) {
    throw profileLookupError;
  }

  if (existingProfile?.role === "accountant") {
    if (existingProfile.status === "active") {
      return {
        message:
          "This accountant already has an active Workspace profile. No changes were made.",
        success: true,
      };
    }
    if (existingProfile.status !== "invited") {
      return {
        message:
          "This accountant profile is suspended. No access was restored; review it in the Workspace before taking further action.",
      };
    }

    const authUser = await getAuthUserById(adminClient, existingProfile.id);
    if (authUser.email?.toLowerCase() !== email) {
      return {
        message:
          "The Auth email does not match the invited profile. No changes were made; review the account before retrying.",
      };
    }

    return sendLinkAndFinish(
      sessionClient,
      adminClient,
      actor.id,
      authUser,
      email
    );
  }

  if (existingProfile) {
    const isRetryablePartialProvision =
      existingProfile.role === "employee" &&
      existingProfile.status === "invited" &&
      (await hasPendingProvisionRequest(
        adminClient,
        existingProfile.id
      ));

    if (!isRetryablePartialProvision) {
      return {
        message:
          "This email already belongs to a different Workspace profile. No role or access was changed; ask a Super Administrator to review the existing profile.",
      };
    }

    const authUser = await getAuthUserById(adminClient, existingProfile.id);
    if (authUser.email?.toLowerCase() !== email) {
      return {
        message:
          "The Auth email does not match the pending profile. No changes were made; review the account before retrying.",
      };
    }

    await recordProvisionRequest(
      sessionClient,
      adminClient,
      actor.id,
      authUser.id,
      email
    );
    const assigned = await assignAccountantRole(
      sessionClient,
      adminClient,
      actor.id,
      authUser.id,
      email
    );

    if (!assigned) {
      return {
        message:
          "Role assignment did not complete. The profile remains invited without Finance access. Submit the same email again to retry safely.",
      };
    }

    return sendLinkAndFinish(
      sessionClient,
      adminClient,
      actor.id,
      authUser,
      email
    );
  }

  let authUser = await findAuthUserByEmail(adminClient, email);
  if (!authUser) {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      email_confirm: false,
    });

    if (error) {
      if (error.code === "email_exists" || error.code === "user_already_exists") {
        authUser = await findAuthUserByEmail(adminClient, email);
      } else {
        await recordProvisionFailure(
          sessionClient,
          adminClient,
          actor.id,
          undefined,
          email,
          "auth_user_creation",
          error.code ?? "auth_user_creation_failed"
        );
        return {
          message:
            "Supabase could not prepare this email account. No Workspace finance access was granted; review the Auth account before retrying.",
        };
      }
    } else {
      if (!data.user) {
        throw new Error("Supabase returned no user after creating the Auth account.");
      }
      authUser = data.user;
    }
  }

  if (!authUser) {
    await recordProvisionFailure(
      sessionClient,
      adminClient,
      actor.id,
      undefined,
      email,
      "auth_user_lookup",
      "auth_user_not_found_after_create"
    );
    return {
      message:
        "Supabase did not return the Auth account. No Workspace profile or Finance access was created; review Auth before retrying.",
    };
  }

  if (authUser.email?.toLowerCase() !== email) {
    return {
      message:
        "The Auth email does not match the requested email. No changes were made; review the account before retrying.",
    };
  }

  await recordProvisionRequest(
    sessionClient,
    adminClient,
    actor.id,
    authUser.id,
    email
  );

  const { error: profileInsertError } = await adminClient
    .from("profiles")
    .insert({
      id: authUser.id,
      email,
      role: "employee",
      status: "invited",
    });

  if (profileInsertError) {
    await recordProvisionFailure(
      sessionClient,
      adminClient,
      actor.id,
      authUser.id,
      email,
      "profile_creation",
      profileInsertError.code ?? "profile_insert_failed"
    );
    return {
      message:
        "The Auth account exists, but its Workspace profile could not be prepared. No Finance access was granted. Submit the same email again to retry safely.",
    };
  }

  const assigned = await assignAccountantRole(
    sessionClient,
    adminClient,
    actor.id,
    authUser.id,
    email
  );

  if (!assigned) {
    return {
      message:
        "Role assignment did not complete. The profile remains invited without Finance access. Submit the same email again to retry safely.",
    };
  }

  const result = await sendLinkAndFinish(
    sessionClient,
    adminClient,
    actor.id,
    authUser,
    email
  );

  revalidatePath("/admin/accountants");
  return result;
}

export async function resendAccountantInvitation(
  _previousState: AccountantInvitationState,
  formData: FormData
): Promise<AccountantInvitationState> {
  const actor = await requireRole(["super_admin"]);
  const parsedProfileId = accountantProfileIdSchema.safeParse(
    formData.get("profileId")
  );

  if (!parsedProfileId.success) {
    return {
      message: "Select an invited accountant before resending a link.",
    };
  }

  const sessionClient = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const { data: profile, error: profileLookupError } = await adminClient
    .from("profiles")
    .select("id, email, role, status")
    .eq("id", parsedProfileId.data)
    .maybeSingle();

  if (profileLookupError) {
    throw profileLookupError;
  }

  if (!profile || profile.role !== "accountant" || profile.status !== "invited") {
    return {
      message:
        "Only an invited accountant can be sent a new link. No profile or access changes were made.",
    };
  }

  const email = profile.email.toLowerCase();
  if (await isRateLimited(adminClient, actor.id, email)) {
    return {
      message: "Invitation limit reached. Wait before trying again.",
    };
  }

  await recordAccountantEvent(sessionClient, adminClient, {
    actorId: actor.id,
    action: "finance.accountant_invitation_requested",
    userId: profile.id,
    email,
  });

  const authUser = await getAuthUserById(adminClient, profile.id);
  if (authUser.email?.toLowerCase() !== email) {
    await recordProvisionFailure(
      sessionClient,
      adminClient,
      actor.id,
      profile.id,
      email,
      "auth_email_verification",
      "auth_profile_email_mismatch"
    );
    return {
      message:
        "The Auth email does not match this invited profile. No link was sent; ask a Super Administrator to review the account.",
    };
  }

  return sendLinkAndFinish(
    sessionClient,
    adminClient,
    actor.id,
    authUser,
    email
  );
}
