"use client";

import { ClockAlert } from "lucide-react";
import { AppIconButton } from "./app-icon-button";
import { AppTooltip } from "./app-tooltip";
import { cn } from "@/lib/utils/cn";

/** Purpose: Reveal an overdue deadline without adding a date row. Inputs: ISO deadline and placement. Output: Accessible alarm with local date and time. Side effects: Opens a tooltip on hover, focus or tap. */
export function OverdueIndicator({
  deadline,
  className,
}: {
  deadline: string;
  className?: string;
}) {
  const label =
    "Overdue · " +
    new Date(deadline).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  return (
    <AppTooltip label={label} tapToOpen>
      <AppIconButton
        label={label}
        className={cn(
          "size-9 border-0 bg-transparent text-error shadow-none hover:bg-error/10 hover:text-error focus-visible:outline-error",
          className,
        )}
      >
        <ClockAlert aria-hidden className="size-4" />
      </AppIconButton>
    </AppTooltip>
  );
}
