"use client";
import { useState, useId } from "react";
import { ChevronDown, ListTodo } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { formatRelativeDay } from "@/lib/utils/dates";
import type { ActivityEventDto } from "@/types/domain";
import { AppAvatar } from "@/components/ui/app-avatar";
import { AppButton } from "@/components/ui/app-button";
import { ActivityChanges } from "./activity-changes";
import { BidiText } from "./bidi-text";
import { cn } from "@/lib/utils/cn";
type EventSummary = Pick<
  ActivityEventDto,
  "id" | "actor" | "label" | "createdAt" | "metadata"
> &
  Partial<ActivityEventDto>;
export type ActivityFeedItemProps = {
  event: EventSummary;
  todayDate?: string;
  timeZone?: string;
  compact?: boolean;
  className?: string;
};
/** Purpose: Present the same expandable audit row across task, project and profile views.
 * Inputs: Event, optional calendar context and density. Output: Linked context and change details.
 * Side effects: Toggles details and supports navigation to the relevant task.
 */
export function ActivityFeedItem({
  event,
  todayDate,
  timeZone,
  compact = false,
  className,
}: ActivityFeedItemProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const name = event.actor?.displayName ?? "Someone";
  const task = event.task;
  const href = task
    ? todayDate
      ? getTaskActivityHref(task, todayDate)
      : "/tasks/" + task.id
    : null;
  return (
    <article
      className={cn(
        "neo-tile min-w-0 self-start [overflow-wrap:anywhere]",
        compact ? "p-2" : "p-3",
        className,
      )}
    >
      <AppButton
        variant="plain"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-start gap-2 text-start hover:text-brand"
      >
        {!compact && (
          <AppAvatar
            className="size-8 shrink-0"
            name={name}
            src={event.actor?.avatarUrl}
          />
        )}
        <span className="min-w-0 flex-1">
          <span className="block leading-5">
            <BidiText className="font-bold">{name}</BidiText> {event.label}
          </span>
          <time
            dateTime={event.createdAt}
            className="mt-1 block text-xs text-text-secondary"
          >
            {formatRelativeDay(event.createdAt)} ·{" "}
            {new Date(event.createdAt).toLocaleTimeString(undefined, {
              timeZone,
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </AppButton>
      {task && href && (
        <Link
          prefetch={false}
          href={href as Route}
          aria-label={`Open task ${task.title}`}
          className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm font-semibold hover:border-brand hover:text-brand"
        >
          <ListTodo className="size-4 shrink-0 text-brand" aria-hidden />
          <BidiText className="line-clamp-2 min-w-0 flex-1 text-start">
            {task.title}
          </BidiText>
        </Link>
      )}
      <div id={id} hidden={!open}>
        {open && (
          <div className="mt-2 grid min-w-0 grid-cols-1 text-xs">
            <ActivityChanges metadata={event.metadata} />
            <time
              dateTime={event.createdAt}
              className="py-1 text-text-secondary"
              title={event.id}
            >
              {new Date(event.createdAt).toLocaleString(undefined, { timeZone })}
            </time>
            {task && <p>Scheduled · {task.scheduledDate}</p>}
          </div>
        )}
      </div>
    </article>
  );
}
function getTaskActivityHref(
  task: NonNullable<ActivityEventDto["task"]>,
  todayDate: string,
) {
  const taskId = encodeURIComponent(task.id);
  if (task.archivedAt) return `/task-history?view=archived&task=${taskId}`;
  if (task.scheduledDate < todayDate) return `/task-history?view=missed&task=${taskId}`;
  return `/weekly?date=${task.scheduledDate}&task=${taskId}`;
}
