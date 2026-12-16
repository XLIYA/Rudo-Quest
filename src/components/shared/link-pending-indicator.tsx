"use client";

import { useLinkStatus } from "next/link";

/**
 * Purpose: Keep the current screen visible while a protected destination loads.
 * Inputs: Optional compact size for mobile tabs and pending state from the parent link.
 * Output: An inset progress accent without changing the link's layout.
 * Side effects: None.
 */
export function LinkPendingIndicator({ compact = false }: { compact?: boolean }) {
  const { pending } = useLinkStatus();
  return pending ? (
    <span
      role="status"
      className={`pointer-events-none absolute bottom-0.5 animate-pulse rounded-full bg-brand motion-reduce:animate-none ${compact ? "inset-x-0 mx-auto h-0.5 w-5" : "inset-x-2 h-1"}`}
    >
      <span className="sr-only">Loading page</span>
    </span>
  ) : null;
}
