"use client";

import { useState } from "react";

const checklistItems = [
  "Contract signed and recorded",
  "Company details verified",
  "Primary billing and operations contacts added",
  "Account manager assigned",
  "Client mailbox/access requirements documented",
  "No mailbox or client password credentials stored",
  "Service rates and monthly hours entered",
  "Portal login tested",
  "Support-ticket routing confirmed",
  "Privacy and export responsibilities reviewed",
] as const;

export function ClientOnboardingChecklist({ clientId }: { clientId: string }) {
  void clientId;
  const [checked, setChecked] = useState<string[]>([]);

  function toggle(item: string) {
    const next = checked.includes(item)
      ? checked.filter((candidate) => candidate !== item)
      : [...checked, item];
    setChecked(next);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Client onboarding checklist</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Session-only progress for this administrator. It is not yet an audited database record.
        </p>
      </div>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        {checklistItems.map((item) => (
          <label
            className="flex min-h-11 items-start gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm leading-5"
            key={item}
          >
            <input
              checked={checked.includes(item)}
              className="mt-0.5 size-4 accent-[var(--brand-blue)]"
              onChange={() => toggle(item)}
              type="checkbox"
            />
            <span>{item}</span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm font-medium text-slate-700">
        {checked.length} of {checklistItems.length} complete
      </p>
    </section>
  );
}
