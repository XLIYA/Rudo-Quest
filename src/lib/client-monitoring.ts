"use client";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Keep reporting off the critical bundle when monitoring is not configured.
// Share one initialization between the router and both error boundaries.
export const clientMonitoring =
  typeof window !== "undefined" && dsn
    ? import("@sentry/nextjs")
        .then((sdk) => {
          sdk.init({
            dsn,
            tracesSampleRate: process.env.NODE_ENV === "development" ? 1 : 0.1,
            replaysSessionSampleRate: 0,
            replaysOnErrorSampleRate: 0,
          });
          return sdk;
        })
        .catch(() => undefined)
    : undefined;
