import { QuestWordmark } from "@/components/shared/quest-wordmark";
import { AppButton } from "@/components/ui/app-button";
import Link from "next/link";

/**
 * Purpose: Render the offline fallback route.
 * Inputs: None.
 * Output: Offline guidance.
 * Side effects: None.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5 text-text-primary">
      <section className="app-card w-full max-w-sm p-6 text-center">
        <QuestWordmark className="mx-auto mb-5" />
        <h1 className="font-display text-4xl font-bold tracking-[-0.03em]">Offline</h1>
        <p className="mt-3 text-sm leading-6 text-text-secondary">
          Rudo Quest can show recently synchronized weekly and dashboard data. Mutations
          stay disabled until reconnection.
        </p>
        <AppButton asChild className="mt-6">
          <Link prefetch={false} href="/dashboard">
            Dashboard
          </Link>
        </AppButton>
      </section>
    </main>
  );
}
