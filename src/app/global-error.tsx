"use client";

import { clientMonitoring } from "@/lib/client-monitoring";
import { useEffect } from "react";
import { AppButton } from "@/components/ui/app-button";
import { AppStateLogo } from "@/components/ui/app-empty-state";

/**
 * Purpose: Render a global failure surface and report App Router crashes.
 * Inputs: Error and reset callback from Next.js.
 * Output: Full-document error UI.
 * Side effects: Sends exception to Sentry.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void clientMonitoring?.then((sdk) => sdk?.captureException(error));
  }, [error]);
  return (
    <html lang="en">
      <body>
        <main className="flex min-h-screen items-center justify-center bg-background p-6 text-text-primary">
          <section className="max-w-sm rounded-lg border border-border bg-surface p-6 shadow-[var(--shadow-raised)]">
            <AppStateLogo size={96} className="mx-auto mb-4" />
            <h1 className="font-display text-xl font-semibold">
              Rudo Quest hit a problem
            </h1>
            <p className="mt-2 text-sm text-text-secondary">
              The application failed to render this view.
            </p>
            <AppButton onClick={reset} className="mt-5">
              Try again
            </AppButton>
          </section>
        </main>
      </body>
    </html>
  );
}
