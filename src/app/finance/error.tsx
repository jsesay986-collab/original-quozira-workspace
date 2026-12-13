"use client";

import { Card, PageHeader } from "@/components/ui";

export default function FinanceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error("Finance route failed", {
    digest: error.digest ?? null,
  });

  return (
    <div className="space-y-7">
      <PageHeader eyebrow="Finance" title="Could not load this page" />
      <Card className="border-amber-200 bg-amber-50 p-5">
        <p className="text-sm leading-6 text-amber-950">
          The finance page could not load. This can happen when an environment
          setting or hosted migration is missing. No page or document was intentionally changed.
        </p>
        <button
          className="mt-4 min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
      </Card>
    </div>
  );
}
