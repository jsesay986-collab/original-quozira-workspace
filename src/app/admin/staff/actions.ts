"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireAdminProfile, requireRole } from "@/lib/auth/guards";
import { getWorkspaceUrl } from "@/lib/auth/workspace-url";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import {
  contactVisibilitySchema,
  positionUpdateSchema,
  staffInvitationSchema,
} from "@/lib/profiles/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseAuthFlowClient } from "@/lib/supabase/auth-flow";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const staffRoles = ["admin", "manager", "employee", "accountant"] as const;
const authUserPageSize = 1000;
const maxAuthUserPages = 20;

type AuthUserSummary = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
};

function isStaffRole(
  role: (typeof staffRoles)[number] | "super_admin" | "client"
): role is (typeof staffRoles)[number] {
  return staffRoles.some((staffRole) => staffRole === role);
}

export type StaffActionState = {
  errors?: {
    email?: string;
    fullName?: string;
    role?: string;
    position?: string;
    clientIds?: string;
  };
  message?: string;
  success?: boolean;
};

export type PositionActionState = {
  message?: string;
  success?: boolean;
};

export type CleanupActionState = {
  message?: string;
  success?: boolean;
};

export type OffboardActionState = {
  message?: string;
  success?: boolean;
};

function isProfileEnabled() {
  return areProfileFeaturesEnabled();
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

  throw new Error("Could not safely finish the Auth email lookup within the supported page limit.");
}

async function sendStaffInvitation(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  user: AuthUserSummary,
  email: string
) {
  const inviteRedirect = new URL("/auth/invite/confirm", getWorkspaceUrl());
  inviteRedirect.searchParams.set("type", "invite");

  if (!user.email_confirmed_at) {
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

async function countRecentStaffInvites(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  email: string
) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const actionNames = [
    "staff.user_invitation_requested",
    "staff.user_invitation_resent_requested",
  ];
  const [emailRequests, actorRequests] = await Promise.all([
    adminClient
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .in("action", actionNames)
      .contains("new_data", { email })
      .gte("created_at", since),
    adminClient
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .in("action", actionNames)
      .eq("actor_id", actorId)
      .gte("created_at", since),
  ]);
  if (emailRequests.error) throw emailRequests.error;
  if (actorRequests.error) throw actorRequests.error;
  if (emailRequests.count === null || actorRequests.count === null) {
    throw new Error("Supabase returned no count for staff invitation limits.");
  }
  return emailRequests.count >= 5 || actorRequests.count >= 20;
}

async function logStaffInvite(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  details: {
    actorId: string;
    action: string;
    userId?: string;
    email: string;
    role: string;
    reason?: string;
    clientCount?: number;
  }
) {
  await recordAuditEvent(
    supabase,
    {
      actor_id: details.actorId,
      action: details.action,
      entity_type: "staff_invitation",
      entity_id: details.userId,
      new_data: {
        email: details.email,
        role: details.role,
        ...(details.reason ? { reason: details.reason } : {}),
        ...(details.clientCount !== undefined
          ? { client_count: details.clientCount }
          : {}),
      },
    },
    adminClient
  );
}

export async function inviteStaffMember(
  _previousState: StaffActionState,
  formData: FormData
): Promise<StaffActionState> {
  const actor = await requireRole(["super_admin"]);
  if (!isProfileEnabled()) {
    return {
      message: "Staff invitations are unavailable until the reviewed profile migrations are enabled.",
    };
  }

  const parsed = staffInvitationSchema.safeParse({
    email: formData.get("email"),
    fullName: formData.get("fullName"),
    role: formData.get("role"),
    position: formData.get("position"),
    clientIds: formData.getAll("clientIds"),
  });
  if (!parsed.success) {
    const errors: NonNullable<StaffActionState["errors"]> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        (field === "email" ||
          field === "fullName" ||
          field === "role" ||
          field === "position" ||
          field === "clientIds") &&
        errors[field] === undefined
      ) {
        errors[field] = issue.message;
      }
    }
    return { errors };
  }

  const { email, fullName, role, position, clientIds } = parsed.data;
  if (new Set(clientIds).size !== clientIds.length) {
    return { errors: { clientIds: "A client can be selected only once." } };
  }
  let assignmentRows: {
    client_id: string;
    assignment_role: "manager" | "employee";
    assigned_by: string;
  }[] = [];
  if (clientIds.length > 0) {
    if (role !== "manager" && role !== "employee") {
      return {
        errors: {
          clientIds: "Only managers and employees can be assigned to clients.",
        },
      };
    }
    const assignmentRole = role;
    assignmentRows = clientIds.map((clientId) => ({
      client_id: clientId,
      assignment_role: assignmentRole,
      assigned_by: actor.id,
    }));
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  if (await countRecentStaffInvites(adminClient, actor.id, email)) {
    return { message: "Invitation limit reached. Wait before trying again." };
  }

  if (assignmentRows.length > 0) {
    const { data: clients, error: clientsError } = await supabase
      .from("clients")
      .select("id")
      .in("id", clientIds);
    if (clientsError) throw clientsError;
    if (clients.length !== clientIds.length) {
      return { errors: { clientIds: "One or more selected clients are unavailable." } };
    }
  }

  const { data: existingProfile, error: profileLookupError } = await adminClient
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  if (profileLookupError) throw profileLookupError;
  if (existingProfile) {
    return {
      errors: {
        email: "This email already has a Workspace profile. Review that profile before inviting again.",
      },
    };
  }

  await logStaffInvite(supabase, adminClient, {
    actorId: actor.id,
    action: "staff.user_invitation_requested",
    email,
    role,
    clientCount: clientIds.length,
  });

  let authUser = await findAuthUserByEmail(adminClient, email);
  if (!authUser) {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      email_confirm: false,
    });
    if (error) {
      await logStaffInvite(supabase, adminClient, {
        actorId: actor.id,
        action: "staff.user_invitation_failed",
        email,
        role,
        reason: error.code ?? "auth_user_creation_failed",
      });
      return { message: "Supabase could not prepare this email account. No Workspace profile was created." };
    }
    if (!data.user) {
      throw new Error("Supabase returned no user after creating the Auth account.");
    }
    authUser = data.user;
  }

  if (authUser.email?.toLowerCase() !== email) {
    return { message: "The Auth email does not match the requested email. No Workspace profile was created." };
  }

  const { error: insertError } = await adminClient.from("profiles").insert({
    id: authUser.id,
    email,
    full_name: fullName,
    role: "employee",
    status: "invited",
  });
  if (insertError) {
    await logStaffInvite(supabase, adminClient, {
      actorId: actor.id,
      action: "staff.user_invitation_failed",
      userId: authUser.id,
      email,
      role,
      reason: insertError.code ?? "profile_insert_failed",
    });
    return {
      message: "The Auth account exists, but its Workspace profile could not be prepared. No Workspace access was granted.",
    };
  }

  const { error: roleError } = await supabase.rpc("change_staff_role", {
    target_user_id: authUser.id,
    target_role: role,
  });
  if (roleError) {
    await logStaffInvite(supabase, adminClient, {
      actorId: actor.id,
      action: "staff.user_invitation_failed",
      userId: authUser.id,
      email,
      role,
      reason: roleError.code ?? "staff_role_change_failed",
    });
    return {
      message: "The invited profile remains pending with the initial employee role. The requested role was not assigned; review the audit log.",
    };
  }

  if (position) {
    const { error: positionError } = await supabase.rpc("set_profile_position", {
      target_profile_id: authUser.id,
      new_position: position,
    });
    if (positionError) {
      await logStaffInvite(supabase, adminClient, {
        actorId: actor.id,
        action: "staff.user_invitation_failed",
        userId: authUser.id,
        email,
        role,
        reason: positionError.code ?? "position_assignment_failed",
      });
      return {
        message: "The profile and role were prepared, but its position was not saved. Set the position from the staff profile before resending the invitation.",
      };
    }
  }

  if (assignmentRows.length > 0) {
    const { error: assignmentError } = await supabase
      .from("staff_assignments")
      .insert(
        assignmentRows.map((assignment) => ({
          ...assignment,
          employee_id: authUser.id,
        }))
      );
    if (assignmentError) {
      await logStaffInvite(supabase, adminClient, {
        actorId: actor.id,
        action: "staff.user_invitation_failed",
        userId: authUser.id,
        email,
        role,
        reason: assignmentError.code ?? "staff_assignment_failed",
      });
      return {
        message: "The profile was created, but its client assignments were not saved. Review the audit log before sending an invitation.",
      };
    }
  }

  const sendError = await sendStaffInvitation(adminClient, authUser, email);
  if (sendError) {
    await logStaffInvite(supabase, adminClient, {
      actorId: actor.id,
      action: "staff.user_invitation_failed",
      userId: authUser.id,
      email,
      role,
      reason: sendError.code ?? "invitation_email_failed",
    });
    return {
      message: "The staff profile is prepared, but the invitation link could not be sent. Review the profile and audit log before retrying.",
    };
  }

  await logStaffInvite(supabase, adminClient, {
    actorId: actor.id,
    action: "staff.user_invited",
    userId: authUser.id,
    email,
    role,
    clientCount: clientIds.length,
  });
  revalidatePath("/admin/staff");
  revalidatePath("/admin/accountants");
  return { message: "Staff invitation sent.", success: true };
}

export async function setStaffPosition(
  _previousState: PositionActionState,
  formData: FormData
): Promise<PositionActionState> {
  const actor = await requireAdminProfile();
  const parsed = positionUpdateSchema.safeParse({
    profileId: formData.get("profileId"),
    position: formData.get("position"),
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Enter a valid position." };
  }
  if (!isProfileEnabled()) {
    return { message: "Position updates are unavailable until reviewed migrations are enabled." };
  }
  if (parsed.data.profileId === actor.id) {
    return { message: "Ask a different administrator to update your position." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_profile_position", {
    target_profile_id: parsed.data.profileId,
    new_position: parsed.data.position,
  });
  if (error) throw error;

  revalidatePath("/admin/staff");
  revalidatePath(`/admin/staff/${parsed.data.profileId}`);
  revalidatePath("/admin");
  return { message: "Position saved.", success: true };
}

export async function updateStaffContactVisibility(
  _previousState: PositionActionState,
  formData: FormData
): Promise<PositionActionState> {
  await requireAdminProfile();
  const parsed = contactVisibilitySchema.safeParse({
    profileId: formData.get("profileId"),
    showEmail: formData.get("showEmail"),
    showPhone: formData.get("showPhone"),
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Choose valid contact visibility settings." };
  }
  if (!isProfileEnabled()) {
    return { message: "Contact visibility is unavailable until reviewed migrations are enabled." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_profile_client_contact_visibility", {
    target_profile_id: parsed.data.profileId,
    show_email: parsed.data.showEmail,
    show_phone: parsed.data.showPhone,
  });
  if (error) throw error;

  revalidatePath(`/admin/staff/${parsed.data.profileId}`);
  revalidatePath("/portal");
  return { message: "Client contact visibility saved.", success: true };
}

export async function offboardStaffMember(
  _previousState: OffboardActionState,
  formData: FormData
): Promise<OffboardActionState> {
  const actor = await requireRole(["super_admin"]);
  const parsed = z
    .object({
      profileId: z.uuid(),
      reason: z.string().trim().min(10).max(500),
      confirmation: z.literal("OFFBOARD"),
    })
    .safeParse({
      profileId: formData.get("profileId"),
      reason: formData.get("reason"),
      confirmation: formData.get("confirmation"),
    });

  if (!parsed.success) {
    return {
      message:
        "Enter a reason of at least 10 characters and type OFFBOARD to confirm.",
    };
  }
  if (!isProfileEnabled()) {
    return {
      message:
        "Offboarding is unavailable until the reviewed profile migrations are enabled.",
    };
  }
  if (parsed.data.profileId === actor.id) {
    return { message: "You cannot offboard your own account." };
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id,email,role,status")
    .eq("id", parsed.data.profileId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || !isStaffRole(profile.role)) {
    return { message: "Only an active staff profile can be offboarded." };
  }
  if (profile.status === "suspended") {
    return { message: "This staff account is already suspended." };
  }

  const { data: assignments, error: assignmentsError } = await adminClient
    .from("staff_assignments")
    .select("client_id")
    .eq("employee_id", parsed.data.profileId);
  if (assignmentsError) throw assignmentsError;

  const affectedClientIds = Array.from(
    new Set((assignments ?? []).map((assignment) => assignment.client_id))
  );

  const { error: assignmentDeleteError } = await adminClient
    .from("staff_assignments")
    .delete()
    .eq("employee_id", parsed.data.profileId);
  if (assignmentDeleteError) throw assignmentDeleteError;

  const { error: profileUpdateError } = await adminClient
    .from("profiles")
    .update({ status: "suspended" })
    .eq("id", parsed.data.profileId);
  if (profileUpdateError) throw profileUpdateError;

  const { error: authBanError } =
    await adminClient.auth.admin.updateUserById(parsed.data.profileId, {
      ban_duration: "876000h",
    });
  if (authBanError) throw authBanError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "staff.offboarded",
      entity_type: "staff_profile",
      entity_id: parsed.data.profileId,
      new_data: {
        reason: parsed.data.reason,
        previous_status: profile.status,
        affected_client_ids: affectedClientIds,
        affected_client_count: affectedClientIds.length,
        assignment_count: assignments?.length ?? 0,
      },
    },
    adminClient
  );

  revalidatePath("/admin/staff");
  revalidatePath(`/admin/staff/${parsed.data.profileId}`);
  revalidatePath("/admin");
  return {
    message:
      "Staff account suspended, Auth access banned and client assignments revoked.",
    success: true,
  };
}

export async function resendStaffInvitation(
  _previousState: StaffActionState,
  formData: FormData
): Promise<StaffActionState> {
  const actor = await requireRole(["super_admin"]);
  const profileId = z.uuid().safeParse(formData.get("profileId"));
  if (!profileId.success) {
    return { message: "Choose an invited staff profile before resending a link." };
  }
  if (!isProfileEnabled()) {
    return { message: "Staff invitations are unavailable until reviewed migrations are enabled." };
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id,email,role,status")
    .eq("id", profileId.data)
    .maybeSingle();
  if (profileError) throw profileError;
  if (
    !profile ||
    !isStaffRole(profile.role) ||
    profile.status !== "invited"
  ) {
    return { message: "Only an invited staff profile can be sent a new link." };
  }

  const email = profile.email.toLowerCase();
  if (await countRecentStaffInvites(adminClient, actor.id, email)) {
    return { message: "Invitation limit reached. Wait before trying again." };
  }

  const { data: authData, error: authError } =
    await adminClient.auth.admin.getUserById(profile.id);
  if (authError) throw authError;
  if (authData.user.email?.toLowerCase() !== email) {
    return { message: "The Auth email does not match this profile. No link was sent." };
  }

  await logStaffInvite(supabase, adminClient, {
    actorId: actor.id,
    action: "staff.user_invitation_resent_requested",
    userId: profile.id,
    email,
    role: profile.role,
  });
  const sendError = await sendStaffInvitation(adminClient, authData.user, email);
  if (sendError) {
    await logStaffInvite(supabase, adminClient, {
      actorId: actor.id,
      action: "staff.user_invitation_failed",
      userId: profile.id,
      email,
      role: profile.role,
      reason: sendError.code ?? "invitation_resend_failed",
    });
    return { message: "Supabase could not resend the invitation link." };
  }

  await logStaffInvite(supabase, adminClient, {
    actorId: actor.id,
    action: "staff.user_invitation_resent",
    userId: profile.id,
    email,
    role: profile.role,
  });
  revalidatePath("/admin/staff");
  return { message: "Invitation link resent.", success: true };
}

export async function cleanupProfilePhotoObjects(
  _previousState: CleanupActionState,
  _formData: FormData
): Promise<CleanupActionState> {
  void _previousState;
  void _formData;
  await requireRole(["super_admin"]);
  if (!isProfileEnabled()) {
    return { message: "Photo cleanup is unavailable until reviewed migrations are enabled." };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: pendingPhotos, error: pendingError } = await adminClient
    .from("profile_photo_cleanup")
    .select("id,storage_path")
    .is("cleaned_at", null)
    .order("queued_at", { ascending: true })
    .limit(100);
  if (pendingError) throw pendingError;

  let cleaned = 0;
  let failed = 0;
  for (const photo of pendingPhotos) {
    const { error: removeError } = await adminClient.storage
      .from("quozira-profile-photos")
      .remove([photo.storage_path]);

    if (removeError) {
      const { error: recordError } = await adminClient
        .from("profile_photo_cleanup")
        .update({ last_error: removeError.message })
        .eq("id", photo.id)
        .is("cleaned_at", null);
      if (recordError) {
        throw new Error(
          `Photo deletion failed (${removeError.message}) and the cleanup error could not be recorded (${recordError.message}).`
        );
      }
      failed += 1;
      continue;
    }

    const { error: markError } = await adminClient
      .from("profile_photo_cleanup")
      .update({ cleaned_at: new Date().toISOString(), last_error: null })
      .eq("id", photo.id)
      .is("cleaned_at", null);
    if (markError) throw markError;
    cleaned += 1;
  }

  revalidatePath("/admin/staff");
  return {
    message: `Cleanup finished: ${cleaned} photo(s) removed; ${failed} need another retry.`,
    success: failed === 0,
  };
}
