"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;
const clientSnapshot = () => true;
const serverSnapshot = () => false;

/**
 * Purpose: Keep browser-specific details out of the first render of a streamed boundary.
 * Inputs: None.
 * Output: True only after hydration or on a client-only mount.
 * Side effects: None.
 */
export function useHydrated() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
