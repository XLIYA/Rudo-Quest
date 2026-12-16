"use client";

import { useDeferredValue, type ReactNode } from "react";

/**
 * Purpose: Hydrate the visible rows first in long, independently scrolling lists.
 * Inputs: Stable keyed children and the number of rows that fit in the viewport.
 * Output: An initial slice, followed by every row without extra DOM wrappers.
 * Side effects: React can interrupt the remaining render to handle interactions.
 */
export function ProgressiveRows({
  children,
  initialCount = 6,
}: {
  children: ReactNode[];
  initialCount?: number;
}) {
  const expanded = useDeferredValue(true, false);
  return expanded ? children : children.slice(0, initialCount);
}
