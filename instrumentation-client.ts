import { clientMonitoring } from "@/lib/client-monitoring";

/**
 * Purpose: Forward route transitions when browser monitoring is configured.
 * Inputs: Next.js router transition arguments.
 * Output: None.
 * Side effects: Reports the transition once the monitoring SDK is ready.
 */
export function onRouterTransitionStart(
  ...args: Parameters<typeof import("@sentry/nextjs").captureRouterTransitionStart>
) {
  void clientMonitoring?.then((sdk) => sdk?.captureRouterTransitionStart(...args));
}
