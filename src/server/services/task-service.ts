import { areProjectMembers } from "@/server/repositories/project-repository";
import { hasExecutiveAccess, canApproveProjectTask } from "@/lib/project-roles";
import { AppError } from "@/lib/api/errors";
import { runDbTransaction, type DbExecutor } from "@/lib/db/client";
import { getWeekDates } from "@/lib/utils/dates";
import { writeStructuredLog } from "@/server/observability/structured-log";
import type { TaskDto, TaskStatus } from "@/types/domain";
import {
  assertCanMutateTask,
  toggleCompletionState,
} from "@/server/policies/project-policy";
import {
  earnTaskReward,
  lockRewardAccess,
} from "@/server/repositories/task-reward-repository";
import { createActivityEvent } from "@/server/repositories/activity-repository";
import {
  findProjectRole,
  findProjectAccess,
  isProjectMember,
} from "@/server/repositories/project-repository";
import {
  lockStory,
  insertBeforeTask,
  findTaskDto,
  getSubtaskProgress,
  hasAnySubtasks,
  insertTask,
  listSubtasks,
  listTaskActivity,
  listWeekTasks,
  rollUpStoryStatus,
  updateTaskRow,
} from "@/server/repositories/task-repository";
import {
  createNotification,
  deliverPushBestEffort,
} from "@/server/services/notification-service";

/**
 * Purpose: Validate visibility and return a task.
 * Inputs: Actor ID and task ID.
 * Output: Task DTO.
 * Side effects: Reads task and membership.
 */
export async function getTask(userId: string, taskId: string): Promise<TaskDto> {
  const task = await getVisibleTask(userId, taskId);
  if (task.archivedAt) throw new AppError("NOT_FOUND", 404, "Task not found.");
  return task;
}

/**
 * Purpose: Validate visibility while allowing archived tasks for read-only detail/history flows.
 * Inputs: Actor ID and task ID.
 * Output: Visible active or archived task DTO.
 * Side effects: Reads task and project membership.
 */
export async function getVisibleTask(userId: string, taskId: string): Promise<TaskDto> {
  const task = await findTaskDto(taskId, userId);
  if (!task) throw new AppError("NOT_FOUND", 404, "Task not found.");
  await assertCanViewTask(userId, task);
  return task;
}

/**
 * Purpose: List weekly tasks Monday through Sunday. Without a project ID the
 * result contains only personal tasks, keeping Project tasks out of Weekly.
 * Inputs: Actor ID, week start date, and optional project ID.
 * Output: Task DTOs.
 * Side effects: Reads tasks.
 */
export async function getWeekTasks(
  userId: string,
  weekStart: string,
  projectId?: string,
): Promise<TaskDto[]> {
  if (projectId) return getProjectBoardTasks(userId, projectId);
  const dates = getWeekDates(weekStart);
  return listWeekTasks({
    userId,
    from: dates[0] ?? weekStart,
    to: dates[6] ?? weekStart,
    personalOnly: true,
  });
}

/**
 * Purpose: Read a whole project board independently of calendar boundaries.
 * Inputs: Verified viewer ID and project ID.
 * Output: Visible board tasks including completion history.
 * Side effects: Queries tasks scoped to the viewer's project membership.
 */
export function getProjectBoardTasks(userId: string, projectId: string) {
  return listWeekTasks({
    userId,
    projectId,
    includeOpenOutsideWeek: true,
    includeDoneOutsideWeek: true,
  });
}

/**
 * Purpose: List all active tasks assigned to the current user across visible projects.
 * Inputs: Authenticated user ID.
 * Output: Incomplete assigned task DTOs, including subtasks.
 * Side effects: Reads tasks, profile assets, and project membership.
 */
export async function getAssignedTasks(userId: string): Promise<TaskDto[]> {
  const today = new Date().toISOString().slice(0, 10);
  return listWeekTasks({
    userId,
    from: today,
    to: today,
    incompleteOnly: true,
    includeOpenOutsideWeek: true,
    includeSubtasks: true,
    assignedOnly: true,
  });
}

/**
 * Purpose: Create a personal or project task.
 * Inputs: Actor ID and validated task payload.
 * Output: Created task DTO.
 * Side effects: Writes task, activity, and assignment notification.
 */
export async function createTask(
  userId: string,
  payload: Omit<Parameters<typeof insertTask>[0], "createdBy" | "assigneeId"> & {
    assigneeId?: string | null;
  },
): Promise<TaskDto> {
  const assigneeId = payload.projectId ? (payload.assigneeId ?? null) : userId;
  await validateCollaborators(
    payload.projectId,
    assigneeId,
    payload.additionalAssigneeIds,
  );
  if (payload.projectId) {
    const access = await findProjectAccess(payload.projectId, userId);
    if (access?.archivedAt)
      throw new AppError("CONFLICT", 409, "Archived projects are read-only.");
    if (access?.role === "VIEWER" || !access)
      throw new AppError("FORBIDDEN", 403, "Cannot create task.");
    if (assigneeId && !(await isProjectMember(payload.projectId, assigneeId))) {
      throw new AppError("BAD_REQUEST", 400, "Assignee must be a project member.");
    }
  }
  if (payload.parentTaskId) {
    const parent = await getVisibleTask(userId, payload.parentTaskId);
    if (parent.archivedAt || parent.status === "COMPLETE" || parent.status === "DONE") {
      throw new AppError("CONFLICT", 409, "Archived Stories cannot receive subtasks.");
    }
    if (parent.taskType !== "STORY" || parent.parentTaskId) {
      throw new AppError("BAD_REQUEST", 400, "Subtasks require a top-level Story.");
    }
    if (payload.taskType === "STORY") {
      throw new AppError("BAD_REQUEST", 400, "Stories cannot be nested.");
    }
    if (parent.projectId !== payload.projectId) {
      throw new AppError(
        "BAD_REQUEST",
        400,
        "Story and subtask must belong to the same project scope.",
      );
    }
  }
  const result = await runDbTransaction(async (tx) => {
    if (payload.projectId && payload.parentTaskId)
      await assertChecklistOpen(payload.parentTaskId, tx);
    const task = await insertTask({ ...payload, createdBy: userId, assigneeId }, tx);
    await createActivityEvent(
      {
        actorId: userId,
        projectId: task.projectId,
        taskId: task.id,
        eventType: "TASK_CREATED",
        metadata: {
          entityType: task.parentTaskId ? "checklist item" : "task",
          before: null,
          after: {
            title: task.title,
            status: task.status,
            priority: task.priority,
            deadlineAt: task.deadlineAt,
            assigneeId: task.assignee?.id ?? null,
          },
          title: task.title,
        },
      },
      tx,
    );
    if (task.parentTaskId) {
      await createActivityEvent(
        {
          actorId: userId,
          projectId: task.projectId,
          taskId: task.parentTaskId,
          eventType: "TASK_UPDATED",
          metadata: {
            entityType: "checklist",
            label: "added " + task.title,
            after: task.id,
            before: null,
          },
        },
        tx,
      );
      await applyStoryRollup(userId, task.parentTaskId, tx);
    }
    return { task, notifications: await notifyAssignments(userId, task, [], tx) };
  });
  await Promise.all(
    result.notifications.map(({ notification, id }) =>
      deliverPushBestEffort(notification, id),
    ),
  );
  return result.task;
}

/**
 * Purpose: Update task fields under optimistic concurrency.
 * Inputs: Actor ID, task ID, expected version, and field changes.
 * Output: Updated task DTO.
 * Side effects: Writes task and activity; may send assignment notification.
 */
export async function updateTask(
  userId: string,
  taskId: string,
  payload: Partial<
    Omit<Parameters<typeof updateTaskRow>[2], "completedAt" | "archivedAt">
  > & {
    version: number;
  },
): Promise<TaskDto> {
  const task = await getTask(userId, taskId);
  if (task.status === "DONE" || task.status === "COMPLETE")
    throw new AppError("CONFLICT", 409, "Completed tasks are read-only.");
  const { version, ...changes } = payload;
  const changedKeys = Object.keys(changes);
  const assignmentOnly =
    changedKeys.length > 0 &&
    changedKeys.every((key) => key === "assigneeId" || key === "additionalAssigneeIds");
  await assertCanEditTask(userId, task, assignmentOnly ? "assign" : "edit");
  if (
    task.taskType === "STORY" &&
    changes.taskType !== undefined &&
    changes.taskType !== "STORY" &&
    (await hasAnySubtasks(task.id))
  ) {
    throw new AppError(
      "CONFLICT",
      409,
      "A Story with Subtasks cannot be changed to another type.",
    );
  }
  if (changes.projectId === null && task.projectId !== null) {
    if (task.createdBy.id !== userId) {
      throw new AppError(
        "FORBIDDEN",
        403,
        "Only the task creator can make this a personal task.",
      );
    }
    changes.assigneeId = userId;
  }
  const targetProjectId =
    changes.projectId === undefined ? task.projectId : changes.projectId;
  if (task.rewardId && targetProjectId !== task.projectId) {
    throw new AppError("CONFLICT", 409, "Reward tasks must stay in their project.");
  }
  const targetAssignee =
    changes.assigneeId === undefined ? (task.assignee?.id ?? null) : changes.assigneeId;
  if (
    (task.assignees?.length ?? 0) > 1 &&
    (targetProjectId !== task.projectId ||
      (changes.assigneeId !== undefined && changes.additionalAssigneeIds === undefined))
  )
    changes.additionalAssigneeIds ??= [];
  await validateCollaborators(
    targetProjectId,
    targetAssignee,
    changes.additionalAssigneeIds,
  );
  if (targetProjectId && targetProjectId !== task.projectId) {
    const targetAccess = await findProjectAccess(targetProjectId, userId);
    if (targetAccess?.archivedAt) {
      throw new AppError("CONFLICT", 409, "Archived projects are read-only.");
    }
    if (targetAccess?.role === "VIEWER" || !targetAccess) {
      throw new AppError("FORBIDDEN", 403, "Cannot move task into this project.");
    }
  }
  if (
    targetProjectId &&
    targetAssignee &&
    !(await isProjectMember(targetProjectId, targetAssignee))
  ) {
    throw new AppError("BAD_REQUEST", 400, "Assignee must be a project member.");
  }
  if (!targetProjectId && targetAssignee !== userId) {
    throw new AppError("BAD_REQUEST", 400, "Personal tasks cannot be reassigned.");
  }
  const result = await runDbTransaction(async (tx) => {
    if (task.projectId && task.parentTaskId)
      await assertChecklistOpen(task.parentTaskId, tx);
    const updated = await updateTaskRow(taskId, version, changes, userId, tx);
    if (!updated) throw new AppError("CONFLICT", 409, "Task changed on another device.");
    const eventType =
      assignedIds(task).join() !== assignedIds(updated).join()
        ? "TASK_ASSIGNED"
        : "TASK_UPDATED";
    await createActivityEvent(
      {
        actorId: userId,
        projectId: updated.projectId,
        taskId,
        eventType,
        metadata: {
          entityType: "task",
          changes: Object.fromEntries(
            Object.keys(changes)
              .map((key) => {
                if (key === "additionalAssigneeIds")
                  return [
                    "assignees",
                    {
                      before: assignedIds(task).join(", "),
                      after: assignedIds(updated).join(", "),
                    },
                  ];
                const field = key as keyof TaskDto;
                const before =
                  task.projectId !== updated.projectId && key !== "projectId"
                    ? null
                    : key === "assigneeId"
                      ? task.assignee?.id
                      : task[field];
                const after =
                  key === "assigneeId" ? updated.assignee?.id : updated[field];
                return [field, { before: before ?? null, after: after ?? null }];
              })
              .filter(
                ([, value]) => typeof value === "object" && value.before !== value.after,
              ),
          ),
        },
      },
      tx,
    );
    return {
      updated,
      notifications: await notifyAssignments(userId, updated, assignedIds(task), tx),
    };
  });
  await Promise.all(
    result.notifications.map(({ notification, id }) =>
      deliverPushBestEffort(notification, id),
    ),
  );
  return result.updated;
}

/**
 * Purpose: Transition a task to IN_PROGRESS.
 * Inputs: Actor ID, task ID, expected version.
 * Output: Updated task DTO.
 * Side effects: Writes task state and activity.
 */
export async function startTask(
  userId: string,
  taskId: string,
  version: number,
): Promise<TaskDto> {
  const task = await getTask(userId, taskId);
  await assertCanEditTask(userId, task, "transition");
  assertTaskVersion(task, version);
  if (task.status !== "TODO") return task;
  return commitTaskTransition(
    userId,
    taskId,
    version,
    {
      status: "IN_PROGRESS",
      previousStatus: null,
    },
    "TASK_STARTED",
  );
}

/**
 * Purpose: Finalize a reviewed project task or complete a personal task.
 * Inputs: Actor ID, task ID, expected version.
 * Output: Updated task DTO.
 * Side effects: Writes task completion timestamp and activity.
 */
export async function completeTask(
  userId: string,
  taskId: string,
  version: number,
): Promise<TaskDto> {
  const task = await getTask(userId, taskId);
  await assertCanEditTask(userId, task, "transition");
  assertTaskVersion(task, version);
  if (task.status === "DONE") return task;

  return commitTaskTransition(
    userId,
    taskId,
    version,
    {
      status: "DONE",
      previousStatus: task.status,
      completedAt: new Date(),
    },
    "TASK_COMPLETED",
  );
}

/**
 * Purpose: Reopen a completed task to its previous non-done state.
 * Inputs: Actor ID, task ID, expected version.
 * Output: Updated task DTO.
 * Side effects: Writes task status and activity.
 */
export async function reopenTask(
  userId: string,
  taskId: string,
  version: number,
): Promise<TaskDto> {
  const task = await getTask(userId, taskId);
  await assertCanEditTask(userId, task, "transition");
  assertTaskVersion(task, version);
  const next = toggleCompletionState(task.status, task.previousStatus, new Date());
  if (task.status !== "DONE") return task;
  return commitTaskTransition(userId, taskId, version, next, "TASK_REOPENED");
}

/**
 * Purpose: Move a task to an explicit Kanban status.
 * Inputs: Actor ID, task ID, expected version, and target status.
 * Output: Versioned task DTO in the requested column.
 * Side effects: Writes task state and one matching activity event.
 */
export async function moveTask(
  userId: string,
  taskId: string,
  version: number,
  status: TaskStatus,
  options: { beforeId?: string | null; reason?: string } = {},
): Promise<TaskDto> {
  const task = await getTask(userId, taskId);
  await assertCanEditTask(userId, task, "transition");
  assertTaskVersion(task, version);
  if (task.status === status && options.beforeId === undefined) return task;
  if (status === "DONE") {
    return completeTask(userId, taskId, version);
  }

  const previousStatus =
    status === "PENDING_REVIEW"
      ? task.status === "DONE"
        ? "IN_PROGRESS"
        : task.status
      : null;
  return runDbTransaction(async (tx) => {
    const rank =
      options.beforeId === undefined
        ? {}
        : { position: await insertBeforeTask(task, status, options.beforeId, tx) };
    const changes =
      status === task.status
        ? rank
        : { status, previousStatus, completedAt: null, ...rank };
    const eventType =
      status === task.status
        ? "TASK_REORDERED"
        : task.status === "DONE"
          ? "TASK_REOPENED"
          : options.reason || status === "COMPLETE"
            ? "TASK_REVIEWED"
            : status === "IN_PROGRESS"
              ? "TASK_STARTED"
              : "TASK_UPDATED";
    return commitTaskTransition(
      userId,
      taskId,
      version,
      changes,
      eventType,
      tx,
      options.reason,
    );
  });
}

/**
 * Purpose: Soft-archive a task.
 * Inputs: Actor ID, task ID, expected version.
 * Output: Archived task DTO.
 * Side effects: Sets archived_at and writes activity.
 */
export async function archiveTask(
  userId: string,
  taskId: string,
  version: number,
): Promise<TaskDto> {
  const task = await getTask(userId, taskId);
  await assertCanEditTask(userId, task, "archive");
  return commitTaskTransition(
    userId,
    taskId,
    version,
    { archivedAt: new Date() },
    "TASK_ARCHIVED",
  );
}

/**
 * Purpose: Atomically commit a versioned task transition and its activity event.
 * Inputs: Actor, task, expected version, validated changes, and activity type.
 * Output: Updated task DTO.
 * Side effects: Updates the task and inserts activity in one transaction.
 * Failure behavior: Throws conflict when optimistic concurrency detects a stale version.
 */
async function commitTaskTransition(
  userId: string,
  taskId: string,
  version: number,
  changes: Parameters<typeof updateTaskRow>[2],
  eventType: Parameters<typeof createActivityEvent>[0]["eventType"],
  existingDb?: DbExecutor,
  reason?: string,
): Promise<TaskDto> {
  const operation = async (tx: DbExecutor) => {
    const before = await findTaskDto(taskId, userId, tx);
    if (!before || before.version !== version)
      throw new AppError("CONFLICT", 409, "Task changed on another device.");

    if (before.projectId) {
      const access = await lockRewardAccess(userId, before.projectId, tx);
      if (!access || access.archivedAt)
        throw new AppError("FORBIDDEN", 403, "Project is read-only.");
      assertCanMutateTask(
        userId,
        access.role as import("@/types/domain").ProjectRole,
        assignedIds(before).includes(userId) ? userId : null,
        eventType === "TASK_ARCHIVED" ? "archive" : "transition",
      );
      if (
        before.status === "DONE" &&
        eventType !== "TASK_ARCHIVED" &&
        (eventType !== "TASK_REOPENED" || !hasExecutiveAccess(access.role))
      )
        throw new AppError(
          "FORBIDDEN",
          403,
          "Only the project manager or senior manager may reopen completed tasks.",
        );
      if (
        (changes.status === "DONE" ||
          changes.status === "COMPLETE" ||
          (before.status === "COMPLETE" && eventType !== "TASK_ARCHIVED") ||
          reason) &&
        !canApproveProjectTask(access.role)
      )
        throw new AppError(
          "FORBIDDEN",
          403,
          "A tech lead, project manager or senior manager must approve this task.",
        );
      if (
        changes.status === "COMPLETE" &&
        before.status !== "PENDING_REVIEW" &&
        before.status !== "DONE"
      )
        throw new AppError("CONFLICT", 409, "Submit the task for review first.");
      if (changes.status === "DONE" && before.status !== "COMPLETE")
        throw new AppError(
          "CONFLICT",
          409,
          "Approve the review before marking this task done.",
        );
    } else if (changes.status === "COMPLETE") {
      throw new AppError(
        "CONFLICT",
        409,
        "Only project tasks have a final approval stage.",
      );
    }
    if (before.projectId && before.parentTaskId)
      await assertChecklistOpen(before.parentTaskId, tx);
    if (
      before.taskType === "STORY" &&
      (changes.status === "DONE" || changes.status === "COMPLETE")
    ) {
      if (before.projectId) await lockStory(before.id, tx);
      const progress = await getSubtaskProgress(before.id, tx);
      if (progress.total > progress.completed)
        throw new AppError(
          "CONFLICT",
          409,
          "Complete every active subtask before completing this Story.",
        );
    }
    const updated = await updateTaskRow(taskId, version, changes, userId, tx);
    if (!updated) throw new AppError("CONFLICT", 409, "Task changed on another device.");
    try {
      await createActivityEvent(
        {
          actorId: userId,
          projectId: updated.projectId,
          taskId,
          eventType,
          metadata: {
            changes: Object.fromEntries(
              (["status", "position", "archivedAt", "completedAt"] as const)
                .filter((key) => before[key] !== updated[key])
                .map((key) => [
                  key,
                  { before: before[key] ?? null, after: updated[key] ?? null },
                ]),
            ),
            fromStatus: before.status,
            toStatus: updated.status,
            previousCompletion: before.completedAt,
            completedAt: updated.completedAt,
            beforePosition: before.position,
            afterPosition: updated.position,
            archivedBefore: before.archivedAt,
            archivedAfter: updated.archivedAt,
            reason,
          },
        },
        tx,
      );
    } catch (createEventError) {
      writeStructuredLog(
        "task_transition_activity_event_failed",
        {
          taskId,
          projectId: updated.projectId,
          eventType,
          errorName:
            createEventError instanceof Error ? createEventError.name : "Unknown",
          errorMessage:
            createEventError instanceof Error
              ? createEventError.message
              : String(createEventError),
        },
        "error",
      );
      throw createEventError;
    }
    if (eventType === "TASK_COMPLETED" && updated.rewardId) {
      const entry = await earnTaskReward(updated, userId, tx);
      if (entry)
        await createActivityEvent(
          {
            actorId: userId,
            projectId: updated.projectId,
            taskId,
            eventType: "REWARD_EARNED",
            metadata: {
              entityType: "reward",
              rewardId: entry.rewardId,
              before: 0,
              after: entry.amountToman,
              amountToman: entry.amountToman,
            },
          },
          tx,
        );
    }
    if (updated.parentTaskId) {
      try {
        await createActivityEvent(
          {
            actorId: userId,
            projectId: updated.projectId,
            taskId: updated.parentTaskId,
            eventType: "TASK_UPDATED",
            metadata: {
              entityType: "checklist",
              label: updated.title,
              childId: updated.id,
              fromStatus: before.status,
              toStatus: updated.status,
              before: { status: before.status, archivedAt: before.archivedAt },
              after: { status: updated.status, archivedAt: updated.archivedAt },
            },
          },
          tx,
        );
        await applyStoryRollup(userId, updated.parentTaskId, tx);
      } catch (rollupError) {
        writeStructuredLog(
          "task_transition_story_rollup_failed",
          {
            taskId,
            projectId: updated.projectId,
            storyId: updated.parentTaskId,
            errorName: rollupError instanceof Error ? rollupError.name : "Unknown",
            errorMessage:
              rollupError instanceof Error ? rollupError.message : String(rollupError),
          },
          "error",
        );
        throw rollupError;
      }
    }
    return updated;
  };
  return existingDb ? operation(existingDb) : runDbTransaction(operation);
}

/**
 * Purpose: Persist the activity counterpart of an automatic Story roll-up.
 * Inputs: Actor, Story identity, and current transaction.
 * Output: Void.
 * Side effects: May update the Story and write a matching activity event.
 */
async function applyStoryRollup(
  userId: string,
  storyId: string,
  tx: DbExecutor,
): Promise<void> {
  const rollup = await rollUpStoryStatus(storyId, userId, tx);
  if (!rollup.story || !rollup.transition) return;
  await createActivityEvent(
    {
      actorId: userId,
      projectId: rollup.story.projectId,
      taskId: storyId,
      eventType: rollup.transition === "completed" ? "TASK_COMPLETED" : "TASK_REOPENED",
    },
    tx,
  );
}

/**
 * Purpose: Return active children for a visible Story.
 * Inputs: Viewer and Story identity.
 * Output: Ordered Subtask DTOs.
 * Side effects: Reads Story visibility and child rows.
 */
export async function getStorySubtasks(
  userId: string,
  storyId: string,
): Promise<TaskDto[]> {
  const story = await getVisibleTask(userId, storyId);
  if (story.taskType !== "STORY" || story.parentTaskId) {
    throw new AppError("BAD_REQUEST", 400, "Task is not a top-level Story.");
  }
  return listSubtasks(storyId, userId);
}

/**
 * Purpose: Create a one-level child using its Story's immutable scope defaults.
 * Inputs: Viewer, Story identity, and validated child fields.
 * Output: Created Subtask DTO.
 * Side effects: Writes child/activity and recalculates Story status atomically.
 */
export async function createSubtask(
  userId: string,
  storyId: string,
  payload: {
    title: string;
    description?: string | null;
    iconKey?: TaskDto["iconKey"];
    assigneeId?: string | null;
    additionalAssigneeIds?: string[];
    taskType?: Exclude<TaskDto["taskType"], "STORY">;
    priority?: TaskDto["priority"];
    difficulty?: number;
    scheduledDate?: string;
    scheduledTime?: string | null;
  },
): Promise<TaskDto> {
  const story = await getTask(userId, storyId);
  if (story.taskType !== "STORY" || story.parentTaskId) {
    throw new AppError("BAD_REQUEST", 400, "Subtasks require a top-level Story.");
  }
  return createTask(userId, {
    projectId: story.projectId,
    parentTaskId: story.id,
    assigneeId: payload.assigneeId,
    additionalAssigneeIds: payload.additionalAssigneeIds,
    title: payload.title,
    description: payload.description,
    iconKey: payload.iconKey,
    taskType: payload.taskType ?? "TASK",
    priority: payload.priority ?? "NONE",
    difficulty: payload.difficulty ?? 1,
    scheduledDate: payload.scheduledDate ?? story.scheduledDate,
    scheduledTime: payload.scheduledTime,
    scheduledTimeZone: story.scheduledTimeZone,
  });
}

/**
 * Purpose: Reject stale task actions even when the requested transition is already applied.
 * Inputs: Current task DTO and client-expected version.
 * Output: Void for a current version.
 * Side effects: None.
 * Failure behavior: Throws CONFLICT so clients refetch instead of accepting a stale no-op.
 */
function assertTaskVersion(task: TaskDto, expectedVersion: number): void {
  if (task.version !== expectedVersion) {
    throw new AppError("CONFLICT", 409, "Task changed on another device.");
  }
}

/**
 * Purpose: Read a task's safe activity history.
 * Inputs: Actor ID and task ID.
 * Output: Activity rows.
 * Side effects: Reads task and activity.
 */
export async function getTaskActivity(userId: string, taskId: string) {
  const task = await getVisibleTask(userId, taskId);
  return listTaskActivity(taskId, task.projectId);
}

/**
 * Purpose: Enforce task visibility.
 * Inputs: Actor ID and task DTO.
 * Output: Void when task is visible.
 * Side effects: Reads role for project tasks.
 */
async function assertCanViewTask(userId: string, task: TaskDto): Promise<void> {
  if (!task.projectId) {
    if (task.createdBy.id !== userId && task.assignee?.id !== userId) {
      throw new AppError("NOT_FOUND", 404, "Task not found.");
    }
    return;
  }
  const role = await findProjectRole(task.projectId, userId);
  if (!role) throw new AppError("NOT_FOUND", 404, "Task not found.");
}

/**
 * Purpose: Enforce task mutation permissions.
 * Inputs: Actor ID, task DTO, and requested operation.
 * Output: Void when mutation is permitted.
 * Side effects: Reads role for project tasks.
 */
async function assertCanEditTask(
  userId: string,
  task: TaskDto,
  action: Parameters<typeof assertCanMutateTask>[3],
): Promise<void> {
  if (!task.projectId) {
    if (task.createdBy.id !== userId)
      throw new AppError("FORBIDDEN", 403, "Cannot edit task.");
    return;
  }
  const access = await findProjectAccess(task.projectId, userId);
  if (access?.archivedAt) {
    throw new AppError("CONFLICT", 409, "Archived projects are read-only.");
  }
  assertCanMutateTask(
    userId,
    access?.role ?? null,
    assignedIds(task).includes(userId) ? userId : null,
    action,
  );
}

/** Purpose: Keep a completed project checklist read-only under concurrent actions. Inputs: Parent ID and active transaction. Output: Void. Side effects: Locks the Story row. */
export async function assertChecklistOpen(parent: string, tx: DbExecutor) {
  const story = await lockStory(parent, tx);
  if (
    !story ||
    story.archivedAt ||
    story.status === "COMPLETE" ||
    story.status === "DONE"
  )
    throw new AppError(
      "CONFLICT",
      409,
      "Reopen the Story before changing its checklist.",
    );
}

function assignedIds(task: TaskDto) {
  return task.assignees?.map((a) => a.id) ?? (task.assignee ? [task.assignee.id] : []);
}
async function validateCollaborators(
  project: string | null,
  primary: string | null,
  ids?: string[],
) {
  if (!ids?.length) return;
  if (
    !project ||
    !primary ||
    ids.includes(primary) ||
    !(await areProjectMembers(project, ids))
  )
    throw new AppError("BAD_REQUEST", 400, "Choose distinct members of this project.");
}
async function notifyAssignments(
  actor: string,
  task: TaskDto,
  previous: string[],
  tx: DbExecutor,
) {
  return Promise.all(
    assignedIds(task)
      .filter((id) => id !== actor && !previous.includes(id))
      .map(async (id) => ({
        id,
        notification: await createNotification(
          {
            recipientId: id,
            type: "TASK_ASSIGNED",
            title: "Task assigned",
            body: task.title,
            href: "/tasks/" + task.id,
          },
          tx,
        ),
      })),
  );
}
