"use client";

import { PageHeader } from "@/components/ui";

export default function ProjectsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error("Projects route failed", {
    digest: error.digest ?? null,
  });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Workspace" title="Projects unavailable" />
      <div
        className="rounded-2xl border border-amber-200 bg-amber-50 p-6"
        role="alert"
      >
        <p className="text-sm leading-6 text-amber-900">
          The Projects page could not load because the hosted project tables or
          permissions may be unavailable. No project data was changed.
        </p>
        <button
          className="mt-4 min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
