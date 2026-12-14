"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLifecycleEnabled } from "@/lib/hr/lifecycle-availability";
import {
  canManageHr,
  candidateSchema,
  candidateStageSchema,
  jobOpeningSchema,
  jobOpeningStatusSchema,
  onboardingItemSchema,
  onboardingToggleSchema,
  reviewSchema,
  reviewUpdateSchema,
} from "@/lib/hr/lifecycle";
import { formString } from "@/lib/finance/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const RECRUITING_PATH = "/admin/hr/recruiting";
const ONBOARDING_PATH = "/admin/hr/onboarding";
const REVIEWS_PATH = "/admin/hr/reviews";

function returnTo(path: string, message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${path}?${query.toString()}`);
}

async function requireHrAccess(path: string, requireManager = false) {
  if (!isHrLifecycleEnabled()) {
    returnTo(
      path,
      "HR lifecycle features are disabled until their database migration is applied and verified.",
      "error"
    );
  }
  const profile = await requireStaffProfile();
  if (requireManager && !canManageHr(profile.role)) {
    returnTo(path, "Only managers and admins can perform this action.", "error");
  }
  const supabase = await createSupabaseServerClient();
  return { profile, supabase };
}

export async function createJobOpening(formData: FormData) {
  const { profile, supabase } = await requireHrAccess(RECRUITING_PATH, true);
  const parsed = jobOpeningSchema.safeParse({
    title: formString(formData, "title"),
    department: formString(formData, "department"),
    description: formString(formData, "description"),
    hiring_manager_id: formString(formData, "hiring_manager_id"),
  });

  if (!parsed.success) {
    returnTo(
      RECRUITING_PATH,
      parsed.error.issues[0]?.message ?? "Invalid job opening.",
      "error"
    );
  }

  const { error } = await supabase
    .from("hr_job_openings")
    .insert({ ...parsed.data, created_by: profile.id });
  if (error) returnTo(RECRUITING_PATH, error.message, "error");

  revalidatePath(RECRUITING_PATH);
  returnTo(RECRUITING_PATH, "Job opening created.", "success");
}

export async function updateJobOpeningStatus(formData: FormData) {
  const { supabase } = await requireHrAccess(RECRUITING_PATH, true);
  const parsed = jobOpeningStatusSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
    opened_at: formString(formData, "opened_at"),
    closed_at: formString(formData, "closed_at"),
  });

  if (!parsed.success) {
    returnTo(
      RECRUITING_PATH,
      parsed.error.issues[0]?.message ?? "Invalid status change.",
      "error"
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase
    .from("hr_job_openings")
    .update({
      status: parsed.data.status,
      opened_at:
        parsed.data.status === "open" && !parsed.data.opened_at
          ? today
          : parsed.data.opened_at,
      closed_at:
        parsed.data.status === "closed" && !parsed.data.closed_at
          ? today
          : parsed.data.closed_at,
    })
    .eq("id", parsed.data.id);

  if (error) returnTo(RECRUITING_PATH, error.message, "error");

  revalidatePath(RECRUITING_PATH);
  returnTo(RECRUITING_PATH, "Job opening updated.", "success");
}

export async function deleteJobOpening(formData: FormData) {
  const { supabase } = await requireHrAccess(RECRUITING_PATH, true);
  const id = formString(formData, "id");
  if (!id) returnTo(RECRUITING_PATH, "Missing job opening id.", "error");

  const { error } = await supabase
    .from("hr_job_openings")
    .delete()
    .eq("id", id);

  if (error) returnTo(RECRUITING_PATH, error.message, "error");

  revalidatePath(RECRUITING_PATH);
  returnTo(RECRUITING_PATH, "Job opening deleted.", "success");
}

export async function createCandidate(formData: FormData) {
  const { profile, supabase } = await requireHrAccess(RECRUITING_PATH, true);
  const parsed = candidateSchema.safeParse({
    job_opening_id: formString(formData, "job_opening_id"),
    full_name: formString(formData, "full_name"),
    email: formString(formData, "email"),
    phone: formString(formData, "phone"),
    position: formString(formData, "position"),
    source: formString(formData, "source"),
  });

  if (!parsed.success) {
    returnTo(
      RECRUITING_PATH,
      parsed.error.issues[0]?.message ?? "Invalid candidate.",
      "error"
    );
  }

  const { error } = await supabase
    .from("hr_candidates")
    .insert({ ...parsed.data, created_by: profile.id });
  if (error) returnTo(RECRUITING_PATH, error.message, "error");

  revalidatePath(RECRUITING_PATH);
  returnTo(RECRUITING_PATH, "Candidate added.", "success");
}

export async function updateCandidateStage(formData: FormData) {
  const { supabase } = await requireHrAccess(RECRUITING_PATH, true);
  const parsed = candidateStageSchema.safeParse({
    id: formString(formData, "id"),
    stage: formString(formData, "stage"),
    stage_note: formString(formData, "stage_note"),
    employee_id: formString(formData, "employee_id"),
  });

  if (!parsed.success) {
    returnTo(
      RECRUITING_PATH,
      parsed.error.issues[0]?.message ?? "Invalid stage change.",
      "error"
    );
  }

  const { error } = await supabase
    .from("hr_candidates")
    .update({
      stage: parsed.data.stage,
      stage_note: parsed.data.stage_note,
      employee_id: parsed.data.employee_id,
    })
    .eq("id", parsed.data.id);

  if (error) returnTo(RECRUITING_PATH, error.message, "error");

  revalidatePath(RECRUITING_PATH);
  returnTo(RECRUITING_PATH, "Candidate stage updated.", "success");
}

export async function addOnboardingItem(formData: FormData) {
  const { profile, supabase } = await requireHrAccess(ONBOARDING_PATH);
  const manager = canManageHr(profile.role);
  const parsed = onboardingItemSchema.safeParse({
    employee_id: manager
      ? formString(formData, "employee_id") || profile.id
      : profile.id,
    label: formString(formData, "label"),
    category: formString(formData, "category") || "general",
    is_required: formString(formData, "is_required"),
    due_date: formString(formData, "due_date"),
  });

  if (!parsed.success) {
    returnTo(
      ONBOARDING_PATH,
      parsed.error.issues[0]?.message ?? "Invalid onboarding item.",
      "error"
    );
  }

  const { error } = await supabase.from("hr_onboarding_items").insert({
    ...parsed.data,
    created_by: profile.id,
  });
  if (error) returnTo(ONBOARDING_PATH, error.message, "error");

  revalidatePath(ONBOARDING_PATH);
  returnTo(ONBOARDING_PATH, "Onboarding item added.", "success");
}

export async function toggleOnboardingItem(formData: FormData) {
  const { supabase } = await requireHrAccess(ONBOARDING_PATH);
  const parsed = onboardingToggleSchema.safeParse({
    id: formString(formData, "id"),
    is_done: formString(formData, "is_done"),
  });

  if (!parsed.success) {
    returnTo(ONBOARDING_PATH, "Invalid onboarding item.", "error");
  }

  const { error } = await supabase
    .from("hr_onboarding_items")
    .update({ is_done: parsed.data.is_done === "true" })
    .eq("id", parsed.data.id);

  if (error) returnTo(ONBOARDING_PATH, error.message, "error");

  revalidatePath(ONBOARDING_PATH);
  returnTo(
    ONBOARDING_PATH,
    parsed.data.is_done === "true"
      ? "Item marked done."
      : "Item marked not done.",
    "success"
  );
}

export async function deleteOnboardingItem(formData: FormData) {
  const { supabase } = await requireHrAccess(ONBOARDING_PATH, true);
  const id = formString(formData, "id");
  if (!id) returnTo(ONBOARDING_PATH, "Missing item id.", "error");

  const { error } = await supabase
    .from("hr_onboarding_items")
    .delete()
    .eq("id", id);

  if (error) returnTo(ONBOARDING_PATH, error.message, "error");

  revalidatePath(ONBOARDING_PATH);
  returnTo(ONBOARDING_PATH, "Onboarding item removed.", "success");
}

export async function startOnboarding(formData: FormData) {
  const { profile, supabase } = await requireHrAccess(ONBOARDING_PATH);
  const target =
    canManageHr(profile.role)
      ? formString(formData, "employee_id") || profile.id
      : profile.id;

  const { error } = await supabase.rpc("hr_start_onboarding", {
    target_employee_id: target,
  });

  if (error) returnTo(ONBOARDING_PATH, error.message, "error");

  revalidatePath(ONBOARDING_PATH);
  returnTo(ONBOARDING_PATH, "Onboarding checklist started.", "success");
}

export async function createReview(formData: FormData) {
  const { profile, supabase } = await requireHrAccess(REVIEWS_PATH, true);
  const parsed = reviewSchema.safeParse({
    employee_id: formString(formData, "employee_id"),
    review_period: formString(formData, "review_period"),
    rating: formString(formData, "rating"),
    goals: formString(formData, "goals"),
    strengths: formString(formData, "strengths"),
    improvements: formString(formData, "improvements"),
  });

  if (!parsed.success) {
    returnTo(
      REVIEWS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid review.",
      "error"
    );
  }

  const { error } = await supabase.from("hr_performance_reviews").insert({
    employee_id: parsed.data.employee_id,
    reviewer_id: profile.id,
    review_period: parsed.data.review_period,
    rating: parsed.data.rating,
    goals: parsed.data.goals,
    strengths: parsed.data.strengths,
    improvements: parsed.data.improvements,
  });
  if (error) returnTo(REVIEWS_PATH, error.message, "error");

  revalidatePath(REVIEWS_PATH);
  returnTo(REVIEWS_PATH, "Review created.", "success");
}

export async function updateReviewDraft(formData: FormData) {
  const { supabase } = await requireHrAccess(REVIEWS_PATH);
  const parsed = reviewUpdateSchema.safeParse({
    id: formString(formData, "id"),
    rating: formString(formData, "rating"),
    goals: formString(formData, "goals"),
    strengths: formString(formData, "strengths"),
    improvements: formString(formData, "improvements"),
  });

  if (!parsed.success) {
    returnTo(
      REVIEWS_PATH,
      parsed.error.issues[0]?.message ?? "Invalid review update.",
      "error"
    );
  }

  const { data: updated, error } = await supabase
    .from("hr_performance_reviews")
    .update({
      rating: parsed.data.rating,
      goals: parsed.data.goals,
      strengths: parsed.data.strengths,
      improvements: parsed.data.improvements,
    })
    .eq("id", parsed.data.id)
    .eq("status", "draft")
    .select("id");

  if (error) returnTo(REVIEWS_PATH, error.message, "error");
  if (!updated || updated.length === 0) {
    returnTo(REVIEWS_PATH, "Only draft reviews can be edited.", "error");
  }

  revalidatePath(REVIEWS_PATH);
  returnTo(REVIEWS_PATH, "Review updated.", "success");
}

export async function submitReview(formData: FormData) {
  const { supabase } = await requireHrAccess(REVIEWS_PATH);
  const id = formString(formData, "id");
  if (!id) returnTo(REVIEWS_PATH, "Missing review id.", "error");

  const { data: updated, error } = await supabase
    .from("hr_performance_reviews")
    .update({ status: "submitted" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id");

  if (error) returnTo(REVIEWS_PATH, error.message, "error");
  if (!updated || updated.length === 0) {
    returnTo(REVIEWS_PATH, "Only draft reviews can be submitted.", "error");
  }

  revalidatePath(REVIEWS_PATH);
  returnTo(REVIEWS_PATH, "Review submitted.", "success");
}

export async function acknowledgeReview(formData: FormData) {
  const { supabase } = await requireHrAccess(REVIEWS_PATH);
  const id = formString(formData, "id");
  if (!id) returnTo(REVIEWS_PATH, "Missing review id.", "error");

  const { data: updated, error } = await supabase
    .from("hr_performance_reviews")
    .update({ status: "acknowledged" })
    .eq("id", id)
    .eq("status", "submitted")
    .select("id");

  if (error) returnTo(REVIEWS_PATH, error.message, "error");
  if (!updated || updated.length === 0) {
    returnTo(
      REVIEWS_PATH,
      "Only submitted reviews can be acknowledged.",
      "error"
    );
  }

  revalidatePath(REVIEWS_PATH);
  returnTo(REVIEWS_PATH, "Review acknowledged.", "success");
}
