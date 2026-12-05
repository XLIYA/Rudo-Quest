import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Purpose: Give related content a shared title, actions and neo card surface.
 * Inputs: Heading, optional icon, description, actions and styling.
 * Output: A named content section. Side effects: None.
 */
export function AppPanel({
  title,
  icon,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  icon?: ReactNode;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn("app-card flex min-h-0 min-w-0 flex-col gap-4 p-4 md:p-5", className)}
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {icon ? (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border-2 border-brand/40 bg-brand-soft text-brand shadow-[0_2px_0_var(--ink)]">
              {icon}
            </span>
          ) : (
            <span
              className="h-6 w-1.5 shrink-0 rounded-full bg-brand"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-tight tracking-tight">{title}</h2>
            {description && (
              <p className="mt-1 text-xs leading-5 text-text-secondary">{description}</p>
            )}
          </div>
        </div>
        {action}
      </header>
      <div
        className={cn(
          "grid min-h-0 min-w-0 grid-cols-1 content-start gap-3",
          bodyClassName,
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Purpose: Present aligned labelled metrics. Inputs: Labels, formatted values and optional accent styles.
 * Output: Responsive definition list. Side effects: None.
 */
export function MetricGrid({
  items,
  className,
}: {
  items: readonly { label: string; value: ReactNode; tone?: string }[];
  className?: string;
}) {
  return (
    <dl className={cn("grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4", className)}>
      {items.map(({ label, value, tone }) => (
        <div key={label} className={cn("neo-tile grid content-between gap-1 p-3", tone)}>
          <dt className="text-xs font-semibold">{label}</dt>
          <dd className="font-mono text-lg font-bold tabular-nums [overflow-wrap:anywhere] md:text-xl">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
