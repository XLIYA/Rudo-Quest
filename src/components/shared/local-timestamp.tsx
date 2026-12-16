"use client";

import { useHydrated } from "@/hooks/use-hydrated";

let formatter: Intl.DateTimeFormat | undefined;
let dateFormatter: Intl.DateTimeFormat | undefined;

/**
 * Purpose: Give server and browser the same initial timestamp, then use the device locale.
 * Inputs: ISO timestamp and optional date-only format.
 * Output: Explicit UTC timestamp until hydration, then local date and time.
 * Side effects: Reuses the browser formatter across list rows.
 */
export function useLocalTimestamp(value: string, dateOnly = false) {
  const hydrated = useHydrated();
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  if (dateOnly) {
    if (!hydrated) return date.toISOString().slice(0, 10);
    dateFormatter ??= new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
    return dateFormatter.format(date);
  }
  if (!hydrated) return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  formatter ??= new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return formatter.format(date);
}

/**
 * Purpose: Display an accessible localized time in notification lists and previews.
 * Inputs: ISO timestamp, optional date-only format and text styling.
 * Output: A semantic time element.
 * Side effects: None.
 */
export function LocalTimestamp({
  value,
  className,
  dateOnly,
}: {
  value: string;
  className?: string;
  dateOnly?: boolean;
}) {
  const label = useLocalTimestamp(value, dateOnly);
  return (
    <time dateTime={value} dir="auto" className={className}>
      {label}
    </time>
  );
}
