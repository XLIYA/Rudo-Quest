import {
  Circle,
  CheckCircle2,
  Play,
  Clock3,
  BookOpen,
  Bug,
  Flag,
  FlaskConical,
  ListTodo,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { TaskStatus, TaskPriority, TaskType } from "@/types/domain";

const taskTypePresentation: Record<
  TaskType,
  { label: string; icon: LucideIcon; tone: string }
> = {
  TASK: { label: "Task", icon: ListTodo, tone: "bg-info-soft text-info" },
  STORY: { label: "Story", icon: BookOpen, tone: "bg-violet-soft text-violet" },
  FEATURE: { label: "Feature", icon: Sparkles, tone: "bg-brand-soft text-brand" },
  BUG: { label: "Bug", icon: Bug, tone: "bg-error-soft text-error" },
  TEST: { label: "Test", icon: FlaskConical, tone: "bg-success-soft text-success" },
};

const priorityPresentation: Record<TaskPriority, { label: string; className: string }> = {
  NONE: { label: "None", className: "" },
  LOW: { label: "Low", className: "bg-surface-muted text-text-secondary" },
  MEDIUM: { label: "Medium", className: "bg-brand-soft text-brand" },
  HIGH: { label: "High", className: "bg-warning-soft text-warning" },
  URGENT: { label: "Urgent", className: "bg-error-soft text-error" },
};

export const taskTypeOptions = Object.entries(taskTypePresentation).map(
  ([value, presentation]) => ({ value, label: presentation.label }),
);
export const taskPriorityOptions = Object.entries(priorityPresentation).map(
  ([value, presentation]) => ({ value, label: presentation.label }),
);

/**
 * Purpose: Communicate task type and non-neutral priority with icon and text.
 * Inputs: Persisted task classification.
 * Output: Compact accessible badge group.
 * Side effects: None.
 */
export function TaskClassification({
  compact = false,
  taskType,
  priority,
  className,
}: {
  compact?: boolean;
  taskType: TaskType;
  priority: TaskPriority;
  className?: string;
}) {
  const type = taskTypePresentation[taskType];
  const priorityView = priorityPresentation[priority];
  const TypeIcon = type.icon;

  return (
    <span
      aria-label={`${type.label}, ${priority === "NONE" ? "No" : priorityView.label} priority`}
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md border border-current/25 px-2 py-1 text-[11px] font-bold",
          type.tone,
        )}
      >
        <TypeIcon className="size-3" aria-hidden="true" />
        <span className={compact ? "board-type-label" : undefined}>{type.label}</span>
      </span>
      {priority !== "NONE" ? (
        <span
          title={priorityView.label}
          className={cn(
            "inline-flex items-center gap-1 rounded-md border border-current/25 px-2 py-1 text-[11px] font-semibold",
            priorityView.className,
            compact && "px-1.5",
          )}
        >
          <Flag className="size-3" aria-hidden="true" />
          {compact ? (
            <span className="sr-only">{priorityView.label}</span>
          ) : (
            priorityView.label
          )}
        </span>
      ) : null}
    </span>
  );
}

const states = {
  TODO: { icon: Circle, tone: "text-text-secondary bg-surface-muted" },
  IN_PROGRESS: { icon: Play, tone: "bg-info-soft text-info" },
  PENDING_REVIEW: { icon: Clock3, tone: "bg-warning-soft text-warning" },
  COMPLETE: { icon: CheckCircle2, tone: "bg-violet-soft text-violet" },
  DONE: { icon: CheckCircle2, tone: "bg-success-soft text-success" },
};
/** Purpose: Identify workflow states consistently. Inputs: Status and optional styles.
 * Output: Icon and labelled status chip. Side effects: None. */
export function StatusBadge({
  status,
  className,
}: {
  status: TaskStatus;
  className?: string;
}) {
  const { icon: Icon, tone } = states[status];
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-md border border-current/30 px-2 py-1 text-[11px] font-bold leading-4",
        tone,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {status.replaceAll("_", " ")}
    </span>
  );
}
