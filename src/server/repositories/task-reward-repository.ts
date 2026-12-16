import { adminField, accessRoleField } from "./assignment-fields";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { AppError } from "@/lib/api/errors";
import {
  taskRewardEntries,
  taskRewardAdjustments,
  tasks,
  taskRewards,
  projects,
  projectMemberships,
} from "@/db/schema";
import { getDb, type DbExecutor } from "@/lib/db/client";
import type { CreateTaskRewardInput } from "@/lib/validation/task-rewards";
import type { TaskRewardDto } from "@/types/domain";

/** Purpose: Lock project access during reward writes. Inputs: Actor, project, transaction. Output: Role/archive state. Side effects: Acquires share locks until commit. */
export async function lockRewardAccess(
  userId: string,
  projectId: string,
  tx: DbExecutor,
) {
  const [row] = await tx
    .select({
      role: accessRoleField,
      isAppAdmin: adminField,
      budgetToman: projects.budgetToman,
      archivedAt: projects.archivedAt,
    })
    .from(projectMemberships)
    .innerJoin(projects, eq(projects.id, projectMemberships.projectId))
    .where(and(eq(projects.id, projectId), eq(projectMemberships.userId, userId)))
    .for("update");
  return row;
}

/** Purpose: Read reward groups and completion counts without per-task requests. Inputs: Project. Output: DTO list. Side effects: Reads rewards and tasks. */
export async function listTaskRewards(projectId: string): Promise<TaskRewardDto[]> {
  const rows = await getDb()
    .select({
      reward: taskRewards,
      earnedCount:
        sql<number>`(select count(*) from ${taskRewardEntries} e where e.reward_id=${taskRewards.id})`.mapWith(
          Number,
        ),
      completedCount:
        sql<number>`(select count(*) from ${tasks} where ${tasks.id} = any(${taskRewards.taskIds}) and ${tasks.status} = 'DONE' and ${tasks.archivedAt} is null)`.mapWith(
          Number,
        ),
    })
    .from(taskRewards)
    .where(eq(taskRewards.projectId, projectId))
    .orderBy(desc(taskRewards.createdAt));
  const ids = [...new Set(rows.flatMap(({ reward }) => reward.taskIds))];
  const includedTasks = ids.length
    ? await getDb()
        .select({ id: tasks.id, title: tasks.title })
        .from(tasks)
        .where(and(eq(tasks.projectId, projectId), inArray(tasks.id, ids)))
    : [];
  const taskMap = new Map(includedTasks.map((task) => [task.id, task]));
  return rows.map(({ reward, completedCount, earnedCount }) => ({
    ...reward,
    earnedCount,
    status: reward.status as TaskRewardDto["status"],
    deadline: reward.deadline.toISOString(),
    approvedAt: reward.approvedAt?.toISOString() ?? null,
    completedCount: reward.status === "APPROVED" ? reward.taskIds.length : completedCount,
    includedTasks: reward.taskIds.map(
      (id) => taskMap.get(id) ?? { id, title: "Unavailable task" },
    ),
  }));
}

/** Purpose: Lock selected tasks in stable order. Inputs: IDs and transaction. Output: Stored rows. Side effects: Acquires row locks. */
export function lockRewardTasks(ids: string[], tx: DbExecutor) {
  return tx
    .select()
    .from(tasks)
    .where(inArray(tasks.id, ids))
    .orderBy(asc(tasks.id))
    .for("update");
}

/** Purpose: Create a reward contract and attach all selected versions atomically. Inputs: Actor/project, validated contract, transaction. Output: Reward ID. Side effects: Inserts reward and bumps task versions. */
export async function insertTaskReward(
  userId: string,
  projectId: string,
  input: CreateTaskRewardInput,
  tx: DbExecutor,
) {
  const [reward] = await tx
    .insert(taskRewards)
    .values({
      projectId,
      createdBy: userId,
      title: input.title,
      amountToman: input.amountToman,
      deadline: new Date(input.deadline),
      perTask: input.perTask ?? false,
      allocations: input.perTask ? allocateReward(input) : null,
      taskIds: input.tasks.map((task) => task.id),
    })
    .returning();
  await tx
    .update(tasks)
    .set({
      rewardId: reward!.id,
      version: sql`${tasks.version} + 1`,
      updatedAt: new Date(),
    })
    .where(inArray(tasks.id, reward!.taskIds));
  return reward!.id;
}

/** Purpose: Lock one reward for versioned actions. Inputs: Project/reward and transaction. Output: Stored reward. Side effects: Locks row. */
export async function lockTaskReward(projectId: string, id: string, tx: DbExecutor) {
  const [reward] = await tx
    .select()
    .from(taskRewards)
    .where(and(eq(taskRewards.id, id), eq(taskRewards.projectId, projectId)))
    .for("update");
  return reward;
}

/** Purpose: Persist approval or cancellation. Inputs: Locked reward, actor, action, transaction. Output: Void. Side effects: Updates reward; cancellation releases task assignments. */
export async function finishTaskReward(
  reward: typeof taskRewards.$inferSelect,
  userId: string,
  action: "approve" | "cancel",
  tx: DbExecutor,
) {
  await tx
    .update(taskRewards)
    .set({
      status: action === "approve" ? "APPROVED" : "CANCELLED",
      version: reward.version + 1,
      ...(action === "approve" ? { approvedAt: new Date(), approvedBy: userId } : {}),
    })
    .where(eq(taskRewards.id, reward.id));
  if (action === "cancel")
    await tx
      .update(tasks)
      .set({ rewardId: null, version: sql`${tasks.version} + 1`, updatedAt: new Date() })
      .where(eq(tasks.rewardId, reward.id));
}

/** Purpose: Allocate each whole toman deterministically. Inputs: Validated tasks in selection order and total. Output: Amount by task. Side effects: None. */
export function allocateReward(input: CreateTaskRewardInput) {
  const base = Math.floor(input.amountToman / input.tasks.length),
    remainder = input.amountToman % input.tasks.length;
  return Object.fromEntries(
    input.tasks.map((t, i) => [t.id, t.amountToman ?? base + (i < remainder ? 1 : 0)]),
  );
}
/** Purpose: Record an eligible task's first approval. Inputs: Locked task, approving actor and transaction. Output: Newly earned amount or null. Side effects: Inserts a unique earned entry. */
export async function earnTaskReward(
  task: {
    id: string;
    rewardId: string | null;
    assignee: { id: string } | null;
    completedAt: string | null;
  },
  actor: string,
  tx: DbExecutor,
) {
  if (!task.rewardId || !task.completedAt) return null;
  const [reward] = await tx
    .select()
    .from(taskRewards)
    .where(eq(taskRewards.id, task.rewardId))
    .for("update");
  if (
    !reward?.perTask ||
    reward.status !== "ACTIVE" ||
    new Date(task.completedAt) > reward.deadline
  )
    return null;
  const amount = reward.allocations?.[task.id];
  if (!amount) throw new AppError("CONFLICT", 409, "Reward allocation is missing.");
  const [entry] = await tx
    .insert(taskRewardEntries)
    .values({
      taskId: task.id,
      rewardId: reward.id,
      amountToman: amount,
      approvedBy: actor,
      beneficiaryId: task.assignee?.id ?? null,
    })
    .onConflictDoNothing()
    .returning();
  return entry ?? null;
}
/** Purpose: Read a project budget, allocations, earned entries and corrections. Inputs: Project and executor. Output: Internal ledger totals in toman and auditable entries. Side effects: Executes bounded query groups. */
export async function readLedger(projectId: string, db: DbExecutor = getDb()) {
  const [project] = await db
    .select({ budget: projects.budgetToman })
    .from(projects)
    .where(eq(projects.id, projectId));
  const contracts = await db
    .select()
    .from(taskRewards)
    .where(eq(taskRewards.projectId, projectId));
  const entries = await db
    .select({ entry: taskRewardEntries, title: tasks.title })
    .from(taskRewardEntries)
    .innerJoin(taskRewards, eq(taskRewards.id, taskRewardEntries.rewardId))
    .innerJoin(tasks, eq(tasks.id, taskRewardEntries.taskId))
    .where(eq(taskRewards.projectId, projectId));
  const adjustments = await db
    .select({ adjustment: taskRewardAdjustments })
    .from(taskRewardAdjustments)
    .innerJoin(
      taskRewardEntries,
      eq(taskRewardEntries.taskId, taskRewardAdjustments.taskId),
    )
    .innerJoin(taskRewards, eq(taskRewards.id, taskRewardEntries.rewardId))
    .where(eq(taskRewards.projectId, projectId));
  const active = contracts.filter((c) => c.status !== "CANCELLED");
  const allocated = active.reduce((a, c) => a + c.amountToman, 0);
  const corrections = new Map<string, number>();
  for (const { adjustment: a } of adjustments)
    corrections.set(a.taskId, (corrections.get(a.taskId) ?? 0) + a.deltaToman);
  const items = entries.map(({ entry, title }) => ({
    ...entry,
    title,
    net: entry.amountToman + (corrections.get(entry.taskId) ?? 0),
  }));
  const legacy = active.filter((c) => !c.perTask && c.status === "APPROVED");
  const earned =
    items.reduce((a, e) => a + e.net, 0) + legacy.reduce((a, c) => a + c.amountToman, 0);
  const budget = project?.budget ?? allocated;
  return {
    budget,
    configuredBudget: project?.budget ?? null,
    allocated,
    earned,
    remaining: budget - earned,
    unallocated: budget - allocated,
    eligible: active.reduce((a, c) => a + c.taskIds.length, 0),
    completed: items.length + legacy.reduce((a, c) => a + c.taskIds.length, 0),
    items,
    adjustments: adjustments.map((a) => a.adjustment),
  };
}
/** Purpose: Change a locked project's budget. Inputs: Project, whole toman and transaction. Output: Void. Side effects: Updates the project row. */
export async function writeBudget(projectId: string, amount: number, tx: DbExecutor) {
  await tx
    .update(projects)
    .set({ budgetToman: amount })
    .where(eq(projects.id, projectId));
}
/** Purpose: Append an immutable correction. Inputs: Adjustment identity and transaction. Output: Void. Side effects: Inserts one adjustment. */
export async function appendAdjustment(
  values: typeof taskRewardAdjustments.$inferInsert,
  tx: DbExecutor,
) {
  await tx.insert(taskRewardAdjustments).values(values);
}

/** Purpose: Read a task's allocation and net earned amount. Inputs: Authorized project and task. Output: Contract terms and recorded approval, or null. Side effects: Performs one scoped read. */
export async function readTaskReward(project: string, task: string) {
  const [row] = await getDb()
    .select({
      contract: taskRewards,
      entry: taskRewardEntries,
      delta:
        sql<number>`coalesce((select sum(delta_toman) from task_reward_adjustments where task_id=${tasks.id}),0)`.mapWith(
          Number,
        ),
    })
    .from(tasks)
    .innerJoin(taskRewards, eq(taskRewards.id, tasks.rewardId))
    .leftJoin(taskRewardEntries, eq(taskRewardEntries.taskId, tasks.id))
    .where(
      and(
        eq(tasks.id, task),
        eq(tasks.projectId, project),
        eq(taskRewards.projectId, project),
      ),
    );
  if (!row) return null;
  return {
    title: row.contract.title,
    group: !row.contract.perTask,
    version: row.contract.version,
    editable: row.contract.perTask && !row.entry && row.contract.status === "ACTIVE",
    allocated: row.contract.allocations?.[task] ?? row.contract.amountToman,
    earned: row.entry
      ? row.entry.amountToman + row.delta
      : row.contract.status === "APPROVED"
        ? row.contract.amountToman
        : 0,
    definedBy: row.contract.createdBy,
    approvedBy: row.entry?.approvedBy ?? row.contract.approvedBy,
  };
}

/** Purpose: Revise the unearned allocations of a locked contract. Inputs: Versioned contract, integer amounts, and transaction. Output: Void. Side effects: Updates contract total and revision. */
export async function reviseAllocation(
  reward: typeof taskRewards.$inferSelect,
  allocations: Record<string, number>,
  amountToman: number,
  tx: DbExecutor,
) {
  await tx
    .update(taskRewards)
    .set({ allocations, amountToman, version: reward.version + 1 })
    .where(eq(taskRewards.id, reward.id));
}
