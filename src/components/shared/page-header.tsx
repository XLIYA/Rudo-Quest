import { AppTooltip } from "@/components/ui/app-tooltip";
import { AppIconButton } from "@/components/ui/app-icon-button";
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
          ? "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-1 sm:gap-x-3"
          : "flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className="flex min-w-0 items-center gap-1">
        <h1
          title={title}
          className={`min-w-0 font-display font-semibold tracking-[-0.03em] text-text-primary ${compact ? "line-clamp-2 text-xl [overflow-wrap:anywhere] sm:text-2xl" : inlineAction ? "text-xl min-[380px]:text-2xl sm:text-4xl" : "text-2xl min-[380px]:text-3xl sm:text-4xl"}`}
        >
          <BidiText className="block">{title}</BidiText>
        </h1>
        {description ? (
          <AppTooltip label={description} tapToOpen>
            <AppIconButton
              className="size-8 border-0 bg-transparent text-text-secondary shadow-none"
              label={`About ${title}`}
            >
              <Info size={15} aria-hidden />
            </AppIconButton>
          </AppTooltip>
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
