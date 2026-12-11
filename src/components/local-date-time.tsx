"use client";

import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

export function LocalDateTime({ value }: { value: string }) {
  const formatted = useSyncExternalStore(
    subscribeToNothing,
    () => {
      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return value;
      }

      return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
    },
    () => value
  );

  return <time dateTime={value}>{formatted}</time>;
}
