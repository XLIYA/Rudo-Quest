import { RudoFigure } from "@/components/shared/rudo-figure";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type AppEmptyStateProps = {
  title: string;
  description: string;
  action?: ReactNode;
  fitHeight?: boolean;
};

/**
 * Purpose: Render the application's shared logo in compact empty and error states.
 * Inputs: Optional size and styling classes.
 * Output: Theme-aware inline silhouette shared with the header.
 * Side effects: None.
 */
export function AppStateLogo({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      role="presentation"
      viewBox="0 0 700 700"
      width={size}
      height={size}
      className={cn("shrink-0 text-[var(--state-logo)]", className)}
    >
      <RudoFigure />
    </svg>
  );
}

/**
 * Purpose: Render a friendly empty state with the application logo.
 * Inputs: Title, description, and optional action.
 * Output: Empty state panel.
 * Side effects: None.
 */
export function AppEmptyState({
  title,
  description,
  action,
  fitHeight,
}: AppEmptyStateProps) {
  return (
    <section
      className={cn(
        "rounded-lg border border-dashed border-border bg-surface p-6 text-center",
        fitHeight &&
          "lg:flex lg:flex-1 lg:flex-col lg:items-center lg:justify-center lg:p-2",
      )}
    >
      <AppStateLogo
        size={96}
        className={cn("mx-auto", fitHeight && "lg:min-h-6 lg:shrink lg:max-h-[10dvh]")}
      />
      <h2 className={cn("mt-4 text-lg font-semibold", fitHeight && "lg:mt-1")}>
        {title}
      </h2>
      <p
        className={cn(
          "mx-auto mt-2 max-w-sm text-sm leading-6 text-text-secondary",
          fitHeight && "lg:mt-1 lg:text-xs lg:leading-4",
        )}
      >
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </section>
  );
}
