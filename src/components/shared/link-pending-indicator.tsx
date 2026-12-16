"use client";

import { useLinkStatus } from "next/link";

/**
 * Purpose: Keep the current screen visible while a protected destination loads.
 * Inputs: Pending state from the parent Next.js Link.
 * Output: An inset progress accent without changing the link's layout.
 * Side effects: None.
 */
export function LinkPendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span
      role="status"
      className="pointer-events-none absolute inset-x-2 bottom-0.5 h-1 animate-pulse rounded-full bg-brand motion-reduce:animate-none"
    >
      <span className="sr-only">Loading page</span>
    </span>
  ) : null;
}
