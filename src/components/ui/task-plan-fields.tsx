"use client";
import type { TaskType, TaskPriority } from "@/types/domain";
import { AppDatePicker } from "./app-date-picker";
import { AppSelect } from "./app-select";
import { AppTimePicker } from "./app-time-picker";
import { taskPriorityOptions, taskTypeOptions } from "./task-classification";
import { TaskDifficultyPicker } from "./task-difficulty";
type TaskPlan = {
  taskType: TaskType;
  priority: TaskPriority;
  difficulty: number;
  deadline: string;
  scheduledDate: string;
  scheduledTime: string | null;
};
type Props = TaskPlan & {
  disabled: boolean;
  lockType?: boolean;
  setTaskType: (v: TaskType) => void;
  setPriority: (v: TaskPriority) => void;
  setDifficulty: (v: number) => void;
  setDeadline: (v: string) => void;
  setScheduledDate: (v: string) => void;
  setScheduledTime: (v: string | null) => void;
};
/** Purpose: Share classification and local scheduling fields across task creation and editing.
 * Inputs: Controlled task plan, permissions and field callbacks. Output: Responsive form fields.
 * Side effects: Invokes the corresponding setter when the user edits a field. */
export function TaskPlanFields({
  taskType,
  priority,
  difficulty,
  deadline,
  scheduledDate,
  scheduledTime,
  disabled,
  lockType,
  setTaskType,
  setPriority,
  setDifficulty,
  setDeadline,
  setScheduledDate,
  setScheduledTime,
}: Props) {
  const [deadlineDate = "", deadlineTime] = deadline.split("T");
  return (
    <>
      <AppSelect
        label="Type"
        value={taskType}
        onValueChange={(value) => setTaskType(value as TaskType)}
        options={taskTypeOptions}
        disabled={disabled || lockType}
      />
      <AppSelect
        label="Priority"
        value={priority}
        onValueChange={(value) => setPriority(value as TaskPriority)}
        options={taskPriorityOptions}
        disabled={disabled}
      />
      <TaskDifficultyPicker
        value={difficulty}
        onChange={setDifficulty}
        disabled={disabled}
      />
      <AppDatePicker
        label="Deadline date"
        disabled={disabled}
        value={deadlineDate}
        onValueChange={(date) =>
          setDeadline(date ? date + "T" + (deadlineTime || "23:59") : "")
        }
      />
      <AppTimePicker
        label="Deadline time (local)"
        disabled={disabled || !deadlineDate}
        value={deadlineTime || null}
        allowEmpty={!deadlineDate}
        emptyLabel="Select date first"
        defaultTime="23:59"
        onValueChange={(time) => {
          if (time && deadlineDate) setDeadline(deadlineDate + "T" + time);
        }}
      />
      <AppDatePicker
        label="Scheduled date"
        value={scheduledDate}
        onValueChange={(value) => setScheduledDate(value)}
        disabled={disabled}
        required
      />
      <AppTimePicker
        label="Scheduled time"
        value={scheduledTime}
        onValueChange={setScheduledTime}
        allowEmpty
        emptyLabel="Any time"
        disabled={disabled}
      />
    </>
  );
}
