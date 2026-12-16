import { CalendarDays, ChevronRight, UserRound, ListChecks } from "lucide-react";
import type { TaskDto } from "@/types/domain";
import { AppButton } from "./app-button";
import { AppAvatar } from "./app-avatar";
import { TaskClassification, StatusBadge } from "./task-classification";
import { BidiText } from "@/components/shared/bidi-text";
import { cn } from "@/lib/utils/cn";

/** Purpose: Open a task from a list or history with scannable metadata.
 * Inputs: Task, context, optional styling and open callback. Output: Responsive task card.
 * Side effects: Opens the selected task.
 */
export function TaskSummary({
  task,
  kind = "list",
  showProject = false,
  onOpen,
  className,
}: {
  task: TaskDto;
  showProject?: boolean;
  kind?: "list" | "completed" | "missed" | "archived";
  onOpen: (task: TaskDto) => void;
  className?: string;
}) {
  const date =
    kind === "archived"
      ? task.archivedAt
      : task.status === "DONE"
        ? task.completedAt
        : task.deadlineAt;
  const label =
    kind === "archived" ? "Archived" : task.status === "DONE" ? "Completed" : "Due";
  return (
    <AppButton
      variant="plain"
      aria-label={`Open ${kind === "list" ? "" : kind + " "}task ${task.title}`}
      onClick={() => onOpen(task)}
      className={cn(
        "neo-tile grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 self-start p-3 hover:border-brand hover:bg-surface-elevated lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1fr)_9rem_auto] lg:p-4",
        className,
      )}
    >
      <span className="grid min-w-0 grid-cols-1 gap-2">
        {showProject && (
          <BidiText className="truncate text-xs text-text-secondary">
            {task.project?.title ?? "Personal"}
          </BidiText>
        )}
        <BidiText className="line-clamp-2 text-sm font-bold [overflow-wrap:anywhere] sm:text-base">
          {task.title}
        </BidiText>
        <span className="flex flex-wrap items-center gap-2">
          <TaskClassification taskType={task.taskType} priority={task.priority} />
          {task.subtaskTotal > 0 && (
            <span className="inline-flex items-center gap-1 text-xs">
              <ListChecks className="size-4" />
              {task.subtaskCompleted}/{task.subtaskTotal}
            </span>
          )}
        </span>
      </span>
      <span className="col-start-1 inline-flex min-w-0 items-center gap-2 text-xs text-text-secondary lg:col-start-auto">
        {task.assignee ? (
          <AppAvatar
            name={task.assignee.displayName}
            src={task.assignee.avatarUrl}
            className="size-6 shrink-0"
          />
        ) : (
          <UserRound className="size-4 shrink-0" />
        )}
        <BidiText className="truncate">
          {task.assignees?.map((a) => a.displayName).join(", ") ||
            task.assignee?.displayName ||
            "Unassigned"}
        </BidiText>
      </span>
      <span
        className={cn(
          "col-start-1 inline-flex items-center gap-1.5 text-xs lg:col-start-auto",
          kind === "missed" ? "text-error" : "text-text-secondary",
        )}
      >
        <CalendarDays className="size-4 shrink-0" />
        {date
          ? label +
            " · " +
            new Date(date).toLocaleString(undefined, {
              ...(showProject ? ({ hour: "numeric", minute: "2-digit" } as const) : {}),
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : "No deadline"}
      </span>
      <StatusBadge
        status={task.status}
        className="col-start-2 row-start-1 max-w-24 justify-self-end text-center lg:col-auto lg:row-auto lg:max-w-none"
      />
      <ChevronRight
        className="col-start-2 row-start-2 size-4 justify-self-end text-text-secondary lg:col-auto lg:row-auto"
        aria-hidden
      />
    </AppButton>
  );
}
