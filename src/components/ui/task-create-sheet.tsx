"use client";

import { CheckCircle2 } from "lucide-react";
import { parseISO } from "date-fns";
import { useState, type FormEvent } from "react";
import { useCreateTask } from "@/features/tasks/task-hooks";
import { getMondayWeekStart } from "@/lib/utils/dates";
import type { TaskDto, TaskPriority, TaskType } from "@/types/domain";
import { TaskPlanFields } from "./task-plan-fields";
import { AppButton } from "./app-button";
import { AppInput } from "./app-input";
import { AppDialog } from "./app-dialog";
import { AppTextarea } from "./app-textarea";
import { TaskAssigneeCombobox } from "./task-assignee-combobox";

export type TaskCreateSheetProps = {
  open: boolean;
  project: { id: string; title: string; timeZone: string };
  scheduledDate: string;
  offline?: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (task: TaskDto) => void;
};

/**
 * Purpose: Create a fully classified task from inside a fixed project scope.
 * Inputs: Project context, default schedule date, network state, and lifecycle callbacks.
 * Output: Accessible task creation sheet with optional assignee.
 * Side effects: Posts a task mutation and closes only after successful creation.
 */
export function TaskCreateSheet({
  open,
  project,
  scheduledDate: initialScheduledDate,
  offline = false,
  onOpenChange,
  onCreated,
}: TaskCreateSheetProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledDate, setScheduledDate] = useState(initialScheduledDate);
  const [deadline, setDeadline] = useState("");
  const [scheduledTime, setScheduledTime] = useState<string | null>(null);
  const [people, setPeople] = useState<import("@/types/domain").ProfileSummary[]>([]);
  const assigneeId = people[0]?.id ?? null;
  const [taskType, setTaskType] = useState<TaskType>("TASK");
  const [difficulty, setDifficulty] = useState(1);
  const [priority, setPriority] = useState<TaskPriority>("NONE");
  const weekStart = getMondayWeekStart(parseISO(scheduledDate || initialScheduledDate));
  const createTask = useCreateTask(weekStart);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || offline || createTask.isPending) return;
    try {
      const created = await createTask.mutateAsync({
        title: title.trim(),
        description: description.trim() || null,
        scheduledDate,
        scheduledTime,
        scheduledTimeZone: project.timeZone,
        deadlineAt: deadline ? new Date(deadline).toISOString() : null,
        projectId: project.id,
        assigneeId,
        ...(people.length > 1
          ? { additionalAssigneeIds: people.slice(1).map((a) => a.id) }
          : {}),
        taskType,
        priority,
        difficulty,
      });
      onCreated?.(created);
      onOpenChange(false);
    } catch {
      // The mutation hook reports a safe error and the sheet preserves the draft.
    }
  };

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} title="Create project task">
      <form className="grid gap-5" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-4 sm:col-span-2">
            <AppInput
              label="Title"
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              maxLength={140}
              disabled={offline || createTask.isPending}
              autoFocus
              required
            />
            <AppTextarea
              label="Description"
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
              maxLength={5000}
              rows={4}
              disabled={offline || createTask.isPending}
            />
          </div>
          <AppInput label="Project" value={project.title} disabled readOnly />
          <TaskAssigneeCombobox
            value={assigneeId}
            currentAssignee={null}
            projectId={project.id}
            selected={people}
            onSelectMany={setPeople}
            onChange={(_, p) => setPeople(p ? [p] : [])}
            disabled={offline || createTask.isPending}
          />
          <TaskPlanFields
            disabled={offline || createTask.isPending}
            {...{
              taskType,
              priority,
              difficulty,
              deadline,
              scheduledDate,
              scheduledTime,
              setTaskType,
              setPriority,
              setDifficulty,
              setDeadline,
              setScheduledDate,
              setScheduledTime,
            }}
          />
        </div>
        <div className="flex justify-end border-t border-border pt-4">
          <AppButton
            type="submit"
            disabled={offline || createTask.isPending || !title.trim()}
          >
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Create task
          </AppButton>
        </div>
      </form>
    </AppDialog>
  );
}
