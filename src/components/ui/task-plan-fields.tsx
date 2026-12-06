"use client";
import type { TaskType, TaskPriority } from "@/types/domain";
import { AppInput } from "./app-input";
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
      <AppInput
        type="datetime-local"
        disabled={disabled}
        label="Deadline (local time)"
        value={deadline}
        onChange={(e) => setDeadline(e.target.value)}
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
