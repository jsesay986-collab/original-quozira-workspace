import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { requireActiveProfile, getHomePathForRole } from "@/lib/auth/guards";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { ProfileEditor } from "@/components/profile-editor";
import { MobileSecurityPinSettings } from "@/components/mobile-security-pin-settings";

export const instant = false;

export const metadata = {
  title: "My profile | Quozira Workspace",
};

export default function ProfilePage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-600">Loading your profile...</p>}>
      <ProfilePageContent />
    </Suspense>
  );
}

async function ProfilePageContent() {
  await io();
  const activeProfile = await requireActiveProfile();
  const homePath = getHomePathForRole(activeProfile.role);

  if (!areProfileFeaturesEnabled()) {
    return (
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <PageHeader
          eyebrow="Workspace account"
          title="My profile"
          description="Profile editing will be enabled after its migrations are reviewed, tested and applied to this environment."
        />
        <MobileSecurityPinSettings profileId={activeProfile.id} />
        <Card>
          <Link className="text-sm font-medium text-[var(--brand-blue)] underline" href={homePath}>
            Return to your workspace
          </Link>
        </Card>
      </main>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: profiles, error } = await supabase.rpc("read_my_profile");
  if (error) {
    throw error;
  }
  const profile = profiles[0];
  if (!profile || profile.profile_id !== activeProfile.id) {
    throw new Error("The current profile could not be loaded.");
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link
        className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--brand-blue)] underline underline-offset-4"
        href={homePath}
      >
        Back to workspace
      </Link>
      <PageHeader
        eyebrow="Workspace account"
        title="My profile"
        description="Manage the personal details shown to people who are allowed to see your profile."
      />
      <MobileSecurityPinSettings profileId={activeProfile.id} />
      <Card className="space-y-6">
        <ProfileEditor
          profile={{
            profileId: profile.profile_id,
            email: profile.email,
            fullName: profile.full_name ?? "",
            position: profile.position ?? "",
            avatarPath: profile.avatar_path,
            bio: profile.bio ?? "",
            phone: profile.phone ?? "",
            timezone: profile.timezone,
            role: activeProfile.role,
          }}
        />
      </Card>
    </main>
  );
}
