"use client";
import { taskStep } from "@/lib/task-workflow";

import { overdue } from "@/features/projects/board-filters";
import { TaskDifficulty } from "@/components/ui/task-difficulty";

import { Clock, Play } from "lucide-react";
import type { TaskDto } from "@/types/domain";
import { cn } from "@/lib/utils/cn";
import { getProjectColor } from "@/lib/theme/project-colors";
import { OverdueIndicator } from "./overdue-indicator";
import { AppButton } from "./app-button";
import { AppAvatar } from "./app-avatar";
import { AppIconButton } from "./app-icon-button";
import { TaskCheckbox } from "./task-checkbox";
import { ProjectIconGlyph } from "@/features/projects/project-pickers";
import { StatusBadge, TaskClassification } from "./task-classification";
import { BidiText } from "@/components/shared/bidi-text";

export type TaskRowProps = {
  task: TaskDto;
  disabled?: boolean;
  onOpen: (task: TaskDto) => void;
  onCompleteToggle: (task: TaskDto) => void;
  onStart: (task: TaskDto) => void;
};

/**
 * Purpose: Render a compact task row for weekly and dashboard views.
 * Inputs: Task DTO and action handlers.
 * Output: Keyboard/touch-operable task row.
 * Side effects: Invokes action callbacks.
 */
export function TaskRow({
  task,
  disabled,
  onOpen,
  onCompleteToggle,
  onStart,
}: TaskRowProps) {
  const late = overdue(task, new Date().getTime());
  const color = task.project ? getProjectColor(task.project.colorKey) : null;
  const actionsDisabled = disabled || !task.permissions.canTransition;
  return (
    <article
      data-overdue={late || undefined}
      data-reward={task.rewardId ? "true" : undefined}
      className="neo-tile grid min-w-0 items-center self-start grid-cols-[auto_minmax(0,1fr)_auto] gap-2 p-3 shadow-[var(--shadow-surface)] transition-[border-color,box-shadow,transform] duration-150 hover:border-border-strong hover:shadow-[var(--shadow-raised)] motion-safe:hover:-translate-y-0.5"
    >
      <TaskCheckbox
        checked={task.status === "DONE"}
        disabled={
          actionsDisabled ||
          Boolean(
            task.projectId &&
            (task.status === "PENDING_REVIEW" || task.status === "COMPLETE") &&
            !task.permissions.canApprove,
          )
        }
        label={`${taskStep(task).label} ${task.title}`}
        onChange={() => onCompleteToggle(task)}
      />
      <div className="relative min-w-0">
        <AppButton
          variant="plain"
          onClick={() => onOpen(task)}
          className="block w-full min-h-11 min-w-0 rounded-sm text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <h3
            className={cn("flex items-start gap-2 text-sm font-semibold", late && "pe-8")}
          >
            {task.iconKey ? (
              <ProjectIconGlyph
                iconKey={task.iconKey}
                className="mt-0.5 size-4 shrink-0 text-text-secondary"
              />
            ) : null}
            <BidiText className="line-clamp-2 min-w-0 flex-1 text-start [overflow-wrap:anywhere]">
              {task.title}
            </BidiText>
          </h3>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-xs text-text-secondary">
            <TaskClassification taskType={task.taskType} priority={task.priority} />
            <TaskDifficulty value={task.difficulty} />
            {task.rewardId ? <span className="text-brand">Reward</span> : null}
            {task.project ? (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1">
                <span
                  className="size-2 shrink-0 rounded-sm"
                  style={{ background: color?.main }}
                />
                <BidiText className="truncate">{task.project.title}</BidiText>
              </span>
            ) : (
              <span>Personal</span>
            )}
            {task.scheduledTime ? (
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="size-3" />
                {task.scheduledTime.slice(0, 5)}
              </span>
            ) : null}
            <StatusBadge status={task.status} />
          </div>
        </AppButton>
        {late && task.deadlineAt && (
          <OverdueIndicator
            deadline={task.deadlineAt}
            className="absolute -end-1 -top-2"
          />
        )}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row">
        {task.status === "TODO" ? (
          <AppIconButton
            label={`Start ${task.title}`}
            disabled={actionsDisabled}
            onClick={(event) => {
              event.stopPropagation();
              onStart(task);
            }}
          >
            <Play className="size-4" />
          </AppIconButton>
        ) : null}
        {task.assignee ? (
          <AppAvatar
            name={task.assignee.displayName}
            src={task.assignee.avatarUrl}
            className="size-8"
          />
        ) : null}
      </div>
    </article>
  );
}
