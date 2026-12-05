import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { BidiText } from "@/components/shared/bidi-text";

export type PageHeaderProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  inlineAction?: boolean;
};

/**
 * Purpose: Render consistent page headers for app screens.
 * Inputs: Title, optional description, and optional action.
 * Output: Responsive header row.
 * Side effects: None.
 */
export function PageHeader({
  title,
  description,
  action,
  compact,
  inlineAction,
}: PageHeaderProps) {
  return (
    <header
      className={
        inlineAction
          ? "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1"
          : "flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className="flex min-w-0 items-center gap-1">
        <h1
          title={title}
          className={`min-w-0 font-display font-semibold tracking-[-0.03em] text-text-primary ${compact ? "line-clamp-2 text-xl [overflow-wrap:anywhere] sm:text-2xl" : "text-3xl sm:text-4xl"}`}
        >
          <BidiText className="block">{title}</BidiText>
        </h1>
        {description ? (
          <details className="header-help relative inline-block">
            <summary
              aria-label={`About ${title}`}
              title={description}
              className="grid size-8 cursor-pointer list-none place-items-center rounded-full text-text-tertiary hover:bg-surface-muted"
            >
              <Info size={15} />
            </summary>
            <p className="absolute left-0 z-30 w-56 max-w-[70vw] rounded-lg border border-border bg-surface p-3 text-sm shadow-lg">
              {description}
            </p>
          </details>
        ) : null}
      </div>
      {action ? (
        <div className={inlineAction ? "col-start-2 row-start-1" : "shrink-0"}>
          {action}
        </div>
      ) : null}
    </header>
  );
}
