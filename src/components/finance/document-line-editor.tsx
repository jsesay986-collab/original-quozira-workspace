"use client";

import { useState } from "react";

export function DocumentLineEditor() {
  const [count, setCount] = useState(1);

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">Line items</legend>
      {Array.from({ length: count }, (_, index) => (
        <div
          className="grid gap-3 rounded-lg border border-zinc-200 p-3 md:grid-cols-[minmax(0,1fr)_120px_140px]"
          key={index}
        >
          <label className="space-y-1 text-sm">
            <span>Description</span>
            <input
              className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
              maxLength={2000}
              name="description"
              required
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Quantity</span>
            <input
              className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
              min="0.001"
              name="quantity"
              required
              step="0.001"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Unit price USD</span>
            <input
              className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
              min="0"
              name="unitPrice"
              required
              step="0.01"
              type="number"
            />
          </label>
        </div>
      ))}
      <div className="flex gap-2">
        <button
          className="min-h-10 rounded-lg border border-zinc-300 px-3 text-sm"
          onClick={() => setCount((value) => value + 1)}
          type="button"
        >
          Add line
        </button>
        {count > 1 && (
          <button
            className="min-h-10 rounded-lg border border-zinc-300 px-3 text-sm"
            onClick={() => setCount((value) => value - 1)}
            type="button"
          >
            Remove last line
          </button>
        )}
      </div>
    </fieldset>
  );
}
