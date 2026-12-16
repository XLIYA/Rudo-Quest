import { AppButton } from "@/components/ui/app-button";
import { QuestWordmark } from "@/components/shared/quest-wordmark";
import Link from "next/link";

/**
 * Purpose: Render the compact public entry page for unauthenticated users.
 * Inputs: None.
 * Output: Landing view with auth navigation.
 * Side effects: None.
 */
export function Landing() {
  return (
    <main className="min-h-screen bg-background text-text-primary">
      <section className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-5 py-10">
        <div className="flex items-center gap-3">
          <QuestWordmark className="h-10 sm:h-12" />
          <span className="sr-only">Rudo Quest</span>
        </div>
        <div className="mt-14 max-w-2xl">
          <h1 className="text-4xl font-semibold leading-tight sm:text-6xl">
            Weekly work, visible in seconds.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-text-secondary">
            A calm task planner for small teams that need today, this week, and project
            ownership without heavy workflows.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <AppButton asChild>
              <Link href="/signup">Create account</Link>
            </AppButton>
            <AppButton asChild variant="secondary">
              <Link href="/login">Sign in</Link>
            </AppButton>
          </div>
        </div>
      </section>
    </main>
  );
}
