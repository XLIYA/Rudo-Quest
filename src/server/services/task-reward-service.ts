import { getVisibleTask } from "./task-service";
import { AppError } from "@/lib/api/errors";
import { runDbTransaction } from "@/lib/db/client";
import type { CreateTaskRewardInput } from "@/lib/validation/task-rewards";
import { assertProjectRole } from "@/server/policies/project-policy";
import { findProjectAccess } from "@/server/repositories/project-repository";
import {
  createActivityEvents,
  createActivityEvent,
} from "@/server/repositories/activity-repository";
import {
  reviseAllocation,
  allocateReward,
  readTaskReward,
  readLedger,
  writeBudget,
  appendAdjustment,
  finishTaskReward,
  insertTaskReward,
  listTaskRewards,
  lockRewardAccess,
  lockRewardTasks,
  lockTaskReward,
} from "@/server/repositories/task-reward-repository";
import type { ProjectRole } from "@/types/domain";

/** Purpose: Read project reward contracts. Inputs: Actor/project. Output: Visible reward DTOs. Side effects: Reads membership and rewards. */
export async function getTaskRewards(userId: string, projectId: string) {
  const access = await findProjectAccess(projectId, userId);
  assertProjectRole(access?.role ?? null, "VIEWER");
  return listTaskRewards(projectId);
}

/** Purpose: Create one total reward for multiple unfinished tasks. Inputs: Actor/project and validated input. Output: Reward ID. Side effects: Atomically writes reward, task versions and activity. Failure behavior: Rejects stale, cross-project, archived or already rewarded tasks. */
export async function createTaskReward(
  userId: string,
  projectId: string,
  input: CreateTaskRewardInput,
  singleTaskId?: string,
) {
  return runDbTransaction(async (tx) => {
    const access = await lockRewardAccess(userId, projectId, tx);
    if (singleTaskId) {
      assertProjectRole(access?.role as ProjectRole | null, "VIEWER");
      if (
        !input.perTask ||
        input.tasks.length !== 1 ||
        input.tasks[0]?.id !== singleTaskId
      )
        throw new AppError("BAD_REQUEST", 400, "Select this task only.");
    } else if (!access?.isAppAdmin && access?.role !== "SENIOR_MANAGER")
      throw new AppError(
        "FORBIDDEN",
        403,
        "Only senior managers can add project rewards.",
      );
    if (access?.archivedAt)
      throw new AppError("CONFLICT", 409, "Archived projects are read-only.");
    if (new Date(input.deadline).getTime() <= Date.now())
      throw new AppError("BAD_REQUEST", 400, "Choose a future deadline.");
    if (
      access?.budgetToman != null &&
      (await readLedger(projectId, tx)).allocated + input.amountToman > access.budgetToman
    )
      throw new AppError("CONFLICT", 409, "The allocation exceeds the project budget.");
    const rows = await lockRewardTasks(
      input.tasks.map((task) => task.id),
      tx,
    );
    const versions = new Map(input.tasks.map((task) => [task.id, task.version]));
    if (
      rows.length !== input.tasks.length ||
      rows.some(
        (task) =>
          task.projectId !== projectId ||
          task.archivedAt ||
          task.rewardId ||
          task.status === "DONE" ||
          task.version !== versions.get(task.id),
      )
    ) {
      throw new AppError(
        "CONFLICT",
        409,
        "Some tasks changed or are unavailable. Refresh your selection.",
      );
    }
    const id = await insertTaskReward(userId, projectId, input, tx);
    if (input.perTask) {
      const allocations = allocateReward(input);
      await createActivityEvents(
        input.tasks.map((t) => ({
          actorId: userId,
          projectId,
          taskId: t.id,
          eventType: "TASK_UPDATED",
          metadata: {
            entityType: "reward",
            rewardId: id,
            before: null,
            after: allocations[t.id],
            amountToman: allocations[t.id],
          },
        })),
        tx,
      );
    }
    await createActivityEvent(
      {
        actorId: userId,
        projectId,
        eventType: "PROJECT_UPDATED",
        metadata: {
          rewardId: id,
          action: "reward_created",
          amountToman: input.amountToman,
        },
      },
      tx,
    );
    return { id };
  });
}

/** Purpose: Approve all selected completed tasks before the deadline or cancel an active contract. Inputs: Actor/project/reward, version and action. Output: Reward identity. Side effects: Writes contract and activity atomically. Business rule: The amount is a total in toman; approval records eligibility, without transferring money. */
export async function actOnTaskReward(
  userId: string,
  projectId: string,
  id: string,
  version: number,
  action: "approve" | "cancel",
) {
  return runDbTransaction(async (tx) => {
    const access = await lockRewardAccess(userId, projectId, tx);
    assertProjectRole(access?.role as ProjectRole | null, "ADMIN");
    if (access?.archivedAt)
      throw new AppError("CONFLICT", 409, "Archived projects are read-only.");
    const reward = await lockTaskReward(projectId, id, tx);
    if (!reward) throw new AppError("NOT_FOUND", 404, "Reward not found.");
    if (reward.version !== version || reward.status !== "ACTIVE")
      throw new AppError("CONFLICT", 409, "Reward changed. Refresh and try again.");
    if (
      reward.perTask &&
      (action === "approve" ||
        (await readLedger(projectId, tx)).items.some((e) => e.rewardId === id))
    )
      throw new AppError(
        "CONFLICT",
        409,
        "Task rewards are recorded individually. Use a ledger correction for earned rewards.",
      );
    const rows = await lockRewardTasks(reward.taskIds, tx);
    if (
      action === "approve" &&
      (Date.now() > reward.deadline.getTime() ||
        rows.length !== reward.taskIds.length ||
        rows.some(
          (task) =>
            task.projectId !== projectId ||
            task.rewardId !== id ||
            task.archivedAt ||
            task.status !== "DONE" ||
            !task.completedAt ||
            task.completedAt > reward.deadline,
        ))
    ) {
      throw new AppError(
        "CONFLICT",
        409,
        "Every selected task must be complete and approved before the deadline.",
      );
    }
    await finishTaskReward(reward, userId, action, tx);
    await createActivityEvent(
      {
        actorId: userId,
        projectId,
        eventType: "PROJECT_UPDATED",
        metadata: { rewardId: id, action: `reward_${action}` },
      },
      tx,
    );
    return { id };
  });
}

/** Purpose: Read a project's internal ledger. Inputs: Viewer and project. Output: Authorized balances and entries. Side effects: Reads project scope. */
export async function getProjectLedger(user: string, project: string) {
  const access = await findProjectAccess(project, user);
  assertProjectRole(access?.role ?? null, "VIEWER");
  return readLedger(project);
}
/** Purpose: Change a budget or append a traceable correction. Inputs: Manager, project and validated action. Output: Acknowledgement. Side effects: Locks project and atomically updates the ledger and activity. */
export async function changeProjectLedger(
  user: string,
  project: string,
  input: import("zod").z.infer<
    typeof import("@/lib/validation/task-rewards").ledgerActionSchema
  >,
) {
  return runDbTransaction(async (tx) => {
    const access = await lockRewardAccess(user, project, tx);
    assertProjectRole(
      access?.role as ProjectRole | null,
      input.action === "allocate" ? "VIEWER" : "ADMIN",
    );
    if (access?.archivedAt)
      throw new AppError("CONFLICT", 409, "Archived projects are read-only.");
    const ledger = await readLedger(project, tx);
    if (input.action === "budget") {
      if (input.previous !== ledger.configuredBudget || input.amount < ledger.allocated)
        throw new AppError(
          "CONFLICT",
          409,
          "Refresh the budget and cover all allocated rewards.",
        );
      await writeBudget(project, input.amount, tx);
      await createActivityEvent(
        {
          actorId: user,
          projectId: project,
          eventType: "PROJECT_UPDATED",
          metadata: {
            entityType: "budget",
            before: ledger.configuredBudget,
            after: input.amount,
            amountToman: input.amount,
          },
        },
        tx,
      );
    } else if (input.action === "allocate") {
      const reward = await lockTaskReward(project, input.rewardId, tx);
      if (
        !reward?.perTask ||
        !reward.allocations ||
        reward.status !== "ACTIVE" ||
        reward.version !== input.version ||
        !reward.taskIds.includes(input.taskId) ||
        ledger.items.some((e) => e.taskId === input.taskId)
      )
        throw new AppError(
          "CONFLICT",
          409,
          "Only current, unearned allocations can be changed.",
        );
      const previous = reward.allocations[input.taskId]!,
        delta = input.amount - previous,
        total = reward.amountToman + delta;
      if (
        total > 1e12 ||
        (ledger.configuredBudget !== null &&
          ledger.allocated + delta > ledger.configuredBudget)
      )
        throw new AppError(
          "BAD_REQUEST",
          400,
          "Allocation exceeds the available budget.",
        );
      await reviseAllocation(
        reward,
        { ...reward.allocations, [input.taskId]: input.amount },
        total,
        tx,
      );
      await createActivityEvent(
        {
          actorId: user,
          projectId: project,
          taskId: input.taskId,
          eventType: "TASK_UPDATED",
          metadata: {
            entityType: "reward",
            rewardId: reward.id,
            before: previous,
            after: input.amount,
            amountToman: input.amount,
          },
        },
        tx,
      );
    } else {
      const duplicate = ledger.adjustments.find((a) => a.id === input.id);
      if (duplicate) {
        if (
          duplicate.actorId === user &&
          duplicate.taskId === input.taskId &&
          duplicate.deltaToman === input.delta &&
          duplicate.reason === input.reason
        )
          return { ok: true };
        throw new AppError("CONFLICT", 409, "Adjustment identity already used.");
      }
      const item = ledger.items.find((i) => i.taskId === input.taskId);
      if (
        !item ||
        item.net + input.delta < 0 ||
        item.net + input.delta > item.amountToman
      )
        throw new AppError(
          "BAD_REQUEST",
          400,
          "The adjusted amount must stay within the task allocation.",
        );
      await appendAdjustment(
        {
          id: input.id,
          taskId: input.taskId,
          actorId: user,
          deltaToman: input.delta,
          reason: input.reason,
        },
        tx,
      );
      await createActivityEvent(
        {
          actorId: user,
          projectId: project,
          taskId: input.taskId,
          eventType: "TASK_UPDATED",
          metadata: {
            entityType: "reward",
            before: item.net,
            after: item.net + input.delta,
            reason: input.reason,
            amountToman: input.delta,
          },
        },
        tx,
      );
    }
    return { ok: true };
  });
}

/** Purpose: Inspect the allocation on a visible task. Inputs: Viewer and task ID. Output: Internal reward summary. Side effects: Reads task visibility and terms. */
export async function getTaskRewardSummary(user: string, taskId: string) {
  const task = await getVisibleTask(user, taskId);
  return task.projectId && task.rewardId ? readTaskReward(task.projectId, taskId) : null;
}
