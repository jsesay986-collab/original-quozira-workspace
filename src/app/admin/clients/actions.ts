"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireAdminProfile, requireRole } from "@/lib/auth/guards";
import { hashSensitiveIdentifier } from "@/lib/auth/rate-limit";
import {
  escapeLikePattern,
  getClientCompanyById,
  getClientStaffDetails,
} from "@/lib/clients/data";
import {
  clientCompanySchema,
  clientInvitationSchema,
  clientUserActionSchema,
} from "@/lib/clients/validation";
import { getWorkspaceUrl } from "@/lib/auth/workspace-url";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseAuthFlowClient } from "@/lib/supabase/auth-flow";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type ClientCompanyField =
  | "companyName"
  | "legalName"
  | "billingEmail"
  | "billingAddress"
  | "country"
  | "industry"
  | "status";

export type ClientCompanyActionState = {
  errors?: Partial<Record<ClientCompanyField, string>>;
  message?: string;
};

export type ClientUserActionState = {
  errors?: {
    email?: string;
    fullName?: string;
    role?: string;
    position?: string;
  };
  message?: string;
  success?: boolean;
};

const clientCompanyFields: ClientCompanyField[] = [
  "companyName",
  "legalName",
  "billingEmail",
  "billingAddress",
  "country",
  "industry",
  "status",
];

const invitationRequestActions = [
  "client.user_invitation_requested",
  "client.user_invitation_resent_requested",
];

function companyFormInput(formData: FormData) {
  return clientCompanySchema.safeParse({
    companyName: formData.get("companyName"),
    legalName: formData.get("legalName"),
    billingEmail: formData.get("billingEmail"),
    billingAddress: formData.get("billingAddress"),
    country: formData.get("country"),
    industry: formData.get("industry"),
    status: formData.get("status"),
  });
}

function companyFieldErrors(
  issues: z.ZodIssue[]
): NonNullable<ClientCompanyActionState["errors"]> {
  const errors: NonNullable<ClientCompanyActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];

    if (
      typeof field === "string" &&
      clientCompanyFields.includes(field as ClientCompanyField)
    ) {
      errors[field as ClientCompanyField] ??= issue.message;
    }
  }

  return errors;
}

function formDataString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : null;
}

function clientCompanyInsert(
  values: z.output<typeof clientCompanySchema>
) {
  return {
    company_name: values.companyName,
    legal_name: values.legalName,
    billing_email: values.billingEmail,
    billing_address: values.billingAddress,
    country: values.country,
    industry: values.industry,
  };
}

async function countRecentInviteRequests(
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
    throw new Error("Supabase returned no count for invitation rate limiting.");
  }

  return emailRequests.count >= 5 || actorRequests.count >= 20;
}

async function recordInviteFailure(
  sessionClient: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  userId: string | null,
  clientId: string,
  email: string,
  reason: string
) {
  await recordAuditEvent(
    sessionClient,
    {
      actor_id: actorId,
      action: "client.user_invitation_failed",
      entity_type: "client_user",
      entity_id: userId,
      new_data: {
        client_id: clientId,
        email,
        reason,
      },
    },
    adminClient
  );
}

export async function createClientCompany(
  _previousState: ClientCompanyActionState,
  formData: FormData
): Promise<ClientCompanyActionState> {
  const actor = await requireAdminProfile();
  const parsed = companyFormInput(formData);

  if (!parsed.success) {
    return { errors: companyFieldErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const { data: company, error: createError } = await supabase
    .from("clients")
    .insert(clientCompanyInsert(parsed.data))
    .select("id, company_name, legal_name, billing_email, billing_address, country, industry")
    .single();

  if (createError) {
    throw createError;
  }

  const { data: details, error: detailsError } = await supabase
    .from("client_staff_details")
    .update({ status: parsed.data.status })
    .eq("client_id", company.id)
    .select("status")
    .maybeSingle();

  if (detailsError) {
    throw detailsError;
  }

  if (!details) {
    throw new Error(
      "The company was created, but its staff status row was not available."
    );
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "client.company_created",
      entity_type: "client",
      entity_id: company.id,
      new_data: {
        ...company,
        status: details.status,
      },
    },
    adminClient
  );

  revalidatePath("/admin/clients");
  redirect(`/admin/clients/${company.id}`);
}

export async function updateClientCompany(
  _previousState: ClientCompanyActionState,
  formData: FormData
): Promise<ClientCompanyActionState> {
  const actor = await requireAdminProfile();
  const clientId = z.uuid().safeParse(formDataString(formData, "clientId"));
  const parsed = companyFormInput(formData);

  if (!clientId.success) {
    return { message: "This company link is invalid. Reload the page and retry." };
  }

  if (!parsed.success) {
    return { errors: companyFieldErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const [oldCompany, oldDetails] = await Promise.all([
    getClientCompanyById(supabase, clientId.data),
    getClientStaffDetails(supabase, clientId.data),
  ]);

  if (!oldCompany || !oldDetails) {
    return { message: "This company is no longer available." };
  }

  const { data: company, error: updateError } = await supabase
    .from("clients")
    .update(clientCompanyInsert(parsed.data))
    .eq("id", clientId.data)
    .select("id, company_name, legal_name, billing_email, billing_address, country, industry")
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }

  if (!company) {
    return { message: "This company could not be updated. Reload and retry." };
  }

  const { data: details, error: detailsError } = await supabase
    .from("client_staff_details")
    .update({ status: parsed.data.status })
    .eq("client_id", clientId.data)
    .select("status")
    .maybeSingle();

  if (detailsError) {
    throw detailsError;
  }

  if (!details) {
    throw new Error(
      "Company details were saved, but the staff status row was not available."
    );
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "client.company_updated",
      entity_type: "client",
      entity_id: company.id,
      old_data: {
        ...oldCompany,
        status: oldDetails.status,
      },
      new_data: {
        ...company,
        status: details.status,
      },
    },
    adminClient
  );

  revalidatePath("/admin/clients");
  revalidatePath(`/admin/clients/${clientId.data}`);
  return { message: "Company details saved." };
}

export async function inviteClientUser(
  _previousState: ClientUserActionState,
  formData: FormData
): Promise<ClientUserActionState> {
  const actor = await requireRole(["super_admin"]);
  const parsed = clientInvitationSchema.safeParse({
    clientId: formData.get("clientId"),
    email: formData.get("email"),
    fullName: formData.get("fullName"),
    role: formData.get("role"),
    position: formData.get("position"),
  });

  if (!parsed.success) {
    const errors: NonNullable<ClientUserActionState["errors"]> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        (field === "email" ||
          field === "fullName" ||
          field === "role" ||
          field === "position") &&
        errors[field] === undefined
      ) {
        errors[field] = issue.message;
      }
    }
    return {
      errors,
    };
  }

  const { clientId, email, fullName, position } = parsed.data;
  if (position && !areProfileFeaturesEnabled()) {
    return {
      message: "Position invitations are unavailable until the reviewed profile migrations are enabled.",
    };
  }
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const company = await getClientCompanyById(supabase, clientId);

  if (!company) {
    return { message: "This company is no longer available." };
  }

  if (await countRecentInviteRequests(adminClient, actor.id, email)) {
    return {
      message: "Invitation limit reached. Wait before trying again.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "client.user_invitation_requested",
      entity_type: "client_user",
      new_data: {
        client_id: clientId,
        email_hash: hashSensitiveIdentifier("invitation-email", email),
        role: "client",
      },
    },
    adminClient
  );

  const escapedEmail = escapeLikePattern(email);
  const { data: existingProfiles, error: profileLookupError } = await adminClient
    .from("profiles")
    .select("id")
    .ilike("email", escapedEmail)
    .limit(1);

  if (profileLookupError) {
    throw profileLookupError;
  }

  if (existingProfiles.length > 0) {
    await recordInviteFailure(
      supabase,
      adminClient,
      actor.id,
      existingProfiles[0].id,
      clientId,
      email,
      "workspace_profile_exists"
    );
    return {
      errors: {
        email:
          "This email already has a Workspace profile and cannot be invited as a second account.",
      },
    };
  }

  const inviteRedirect = new URL("/auth/invite/confirm", getWorkspaceUrl());
  inviteRedirect.searchParams.set("type", "invite");
  const { data: invited, error: inviteError } =
    await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo: inviteRedirect.toString(),
    });

  if (inviteError) {
    await recordInviteFailure(
      supabase,
      adminClient,
      actor.id,
      null,
      clientId,
      email,
      inviteError.code ?? "auth_invite_failed"
    );
    return {
      message:
        "Supabase could not send this invitation. Check the email setup and try again.",
    };
  }

  if (!invited.user) {
    throw new Error("Supabase returned no user for a successful invitation.");
  }

  const { error: profileError } = await adminClient.from("profiles").insert({
    id: invited.user.id,
    email,
    full_name: fullName,
    role: "client",
    status: "invited",
  });

  if (profileError) {
    await recordInviteFailure(
      supabase,
      adminClient,
      actor.id,
      invited.user.id,
      clientId,
      email,
      profileError.code ?? "profile_insert_failed"
    );

    return {
      message:
        "The invitation email may have been sent, but the Workspace profile was not created. No company access was granted; contact an administrator before retrying.",
    };
  }

  if (position) {
    const { error: positionError } = await supabase.rpc("set_profile_position", {
      target_profile_id: invited.user.id,
      new_position: position,
    });
    if (positionError) {
      const { data: suspendedProfile, error: suspendError } = await adminClient
        .from("profiles")
        .update({ status: "suspended" })
        .eq("id", invited.user.id)
        .eq("status", "invited")
        .select("id")
        .maybeSingle();
      if (suspendError) {
        throw new Error(
          `The position could not be saved (${positionError.code ?? "unknown"}), and the invited profile could not be disabled (${suspendError.code ?? "unknown"}).`
        );
      }
      if (!suspendedProfile) {
        throw new Error(
          "The position could not be saved and the invited profile's status changed unexpectedly. Review the audit log before retrying."
        );
      }
      await recordInviteFailure(
        supabase,
        adminClient,
        actor.id,
        invited.user.id,
        clientId,
        email,
        positionError.code ?? "position_assignment_failed"
      );
      return {
        message:
          "The invitation email may have been sent, but its position could not be saved. The Workspace profile was disabled; review the audit log before retrying.",
      };
    }
  }

  const { error: membershipError } = await supabase
    .from("client_users")
    .insert({ client_id: clientId, user_id: invited.user.id });

  if (membershipError) {
    const { data: suspendedProfile, error: suspendError } = await adminClient
      .from("profiles")
      .update({ status: "suspended" })
      .eq("id", invited.user.id)
      .eq("status", "invited")
      .select("id")
      .maybeSingle();

    if (suspendError) {
      throw new Error(
        `The company link failed (${membershipError.code ?? "unknown"}), and the invited profile could not be disabled (${suspendError.code ?? "unknown"}).`
      );
    }

    if (!suspendedProfile) {
      throw new Error(
        "The company link failed and the invited profile's status changed unexpectedly. Review the audit log before retrying."
      );
    }

    await recordInviteFailure(
      supabase,
      adminClient,
      actor.id,
      invited.user.id,
      clientId,
      email,
      membershipError.code ?? "membership_insert_failed"
    );

    return {
      message:
        "The invitation email may have been sent, but the company link failed. The Workspace profile was disabled; review the audit log before retrying.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "client.user_invited",
      entity_type: "client_user",
      entity_id: invited.user.id,
      new_data: {
        client_id: clientId,
        email,
        role: "client",
        status: "invited",
      },
    },
    adminClient
  );

  revalidatePath(`/admin/clients/${clientId}`);
  return { message: "Invitation sent.", success: true };
}

export async function resendClientUserInvitation(
  _previousState: ClientUserActionState,
  formData: FormData
): Promise<ClientUserActionState> {
  const actor = await requireAdminProfile();
  const parsed = clientUserActionSchema.safeParse({
    clientId: formData.get("clientId"),
    userId: formData.get("userId"),
  });

  if (!parsed.success) {
    return { message: "This invitation link is invalid. Reload the page and retry." };
  }

  const { clientId, userId } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("user_id")
    .eq("client_id", clientId)
    .eq("user_id", userId)
    .maybeSingle();

  if (membershipError) {
    throw membershipError;
  }

  if (!membership) {
    return { message: "This client user is no longer linked to the company." };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, email, role, status")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw profileError;
  }

  if (
    !profile ||
    profile.role !== "client" ||
    profile.status !== "invited"
  ) {
    return { message: "Only a pending client invitation can be resent." };
  }

  if (await countRecentInviteRequests(adminClient, actor.id, profile.email)) {
    return {
      message: "Invitation limit reached. Wait before trying again.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "client.user_invitation_resent_requested",
      entity_type: "client_user",
      entity_id: userId,
      new_data: {
        client_id: clientId,
        email: profile.email,
        role: "client",
      },
    },
    adminClient
  );

  const { data: authUser, error: authUserError } =
    await adminClient.auth.admin.getUserById(userId);

  if (authUserError) {
    throw authUserError;
  }

  const emailConfirmed = Boolean(authUser.user.email_confirmed_at);
  let sendError: { code?: string | undefined } | null = null;
  let resendMethod: "magiclink" | "invite" = "invite";

  if (emailConfirmed) {
    const authFlowClient = createSupabaseAuthFlowClient();
    const magicLinkRedirect = new URL(
      "/auth/invite/confirm",
      getWorkspaceUrl()
    );
    magicLinkRedirect.searchParams.set("type", "magiclink");
    const { error } = await authFlowClient.auth.signInWithOtp({
      email: profile.email,
      options: {
        emailRedirectTo: magicLinkRedirect.toString(),
        shouldCreateUser: false,
      },
    });
    sendError = error;
    resendMethod = "magiclink";
  } else {
    const inviteRedirect = new URL("/auth/invite/confirm", getWorkspaceUrl());
    inviteRedirect.searchParams.set("type", "invite");
    const { error } = await adminClient.auth.admin.inviteUserByEmail(
      profile.email,
      { redirectTo: inviteRedirect.toString() }
    );
    sendError = error;
  }

  if (sendError) {
    await recordInviteFailure(
      supabase,
      adminClient,
      actor.id,
      userId,
      clientId,
      profile.email,
      sendError.code ?? "email_resend_failed"
    );
    return {
      message:
        "Supabase could not resend the account link. Check the email setup and try again.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "client.user_invitation_resent",
      entity_type: "client_user",
      entity_id: userId,
      new_data: {
        client_id: clientId,
        email: profile.email,
        method: resendMethod,
      },
    },
    adminClient
  );

  revalidatePath(`/admin/clients/${clientId}`);
  return {
    message: emailConfirmed
      ? "A secure invitation acceptance link was sent. The client can set a password after opening it."
      : "Invitation email resent.",
    success: true,
  };
}

export async function cancelClientInvitation(
  _previousState: ClientUserActionState,
  formData: FormData
): Promise<ClientUserActionState> {
  return updateClientUserStatus(formData, "invited", "suspended", "cancel");
}

export async function suspendClientUser(
  _previousState: ClientUserActionState,
  formData: FormData
): Promise<ClientUserActionState> {
  return updateClientUserStatus(formData, "active", "suspended", "suspend");
}

async function updateClientUserStatus(
  formData: FormData,
  expectedStatus: "invited" | "active",
  newStatus: "suspended",
  operation: "cancel" | "suspend"
): Promise<ClientUserActionState> {
  const actor = await requireAdminProfile();
  const parsed = clientUserActionSchema.safeParse({
    clientId: formData.get("clientId"),
    userId: formData.get("userId"),
  });

  if (!parsed.success) {
    return { message: "This account link is invalid. Reload the page and retry." };
  }

  const { clientId, userId } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("user_id")
    .eq("client_id", clientId)
    .eq("user_id", userId)
    .maybeSingle();

  if (membershipError) {
    throw membershipError;
  }

  if (!membership) {
    return { message: "This client user is no longer linked to the company." };
  }

  const { data: existingProfile, error: lookupError } = await adminClient
    .from("profiles")
    .select("id, email, role, status")
    .eq("id", userId)
    .maybeSingle();

  if (lookupError) {
    throw lookupError;
  }

  if (
    !existingProfile ||
    existingProfile.role !== "client" ||
    existingProfile.status !== expectedStatus
  ) {
    return {
      message:
        "The account status has changed. Reload the page to see the latest status.",
    };
  }

  const { data: updatedProfile, error: updateError } = await adminClient
    .from("profiles")
    .update({ status: newStatus })
    .eq("id", userId)
    .eq("role", "client")
    .eq("status", expectedStatus)
    .select("id, status")
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }

  if (!updatedProfile) {
    return {
      message:
        "The account status changed before this update completed. Reload the page.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action:
        operation === "cancel"
          ? "client.user_invitation_cancelled"
          : "client.user_suspended",
      entity_type: "client_user",
      entity_id: userId,
      old_data: {
        client_id: clientId,
        status: existingProfile.status,
      },
      new_data: {
        client_id: clientId,
        status: updatedProfile.status,
      },
    },
    adminClient
  );

  revalidatePath(`/admin/clients/${clientId}`);
  return {
    message:
      operation === "cancel"
        ? "Invitation cancelled. This user cannot accept it."
        : "Client account suspended. Workspace access is blocked.",
    success: true,
  };
}
