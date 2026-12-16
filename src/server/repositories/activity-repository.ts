import { accessRoleField } from "./assignment-fields";
import { executiveRoles } from "@/lib/project-roles";
import { sql } from "drizzle-orm";
import { inArray, and, desc, eq, gte, lte, isNotNull, isNull, lt, or } from "drizzle-orm";
import { AppError } from "@/lib/api/errors";
import { activityEvents, profiles, projectMemberships, tasks } from "@/db/schema";
import { getDb, type DbExecutor } from "@/lib/db/client";
import { createProfileAssetUrlMap, profileAssetUrl } from "@/server/profile-assets";
import type { ActivityEventDto, ActivityEventType } from "@/types/domain";
import { uuidSchema } from "@/lib/validation/common";

type NewActivity = {
  actorId: string | null;
  projectId?: string | null;
  taskId?: string | null;
  eventType: ActivityEventType;
  metadata?: Record<string, unknown>;
};
/** Purpose: Persist related scoped audit events in one statement. Inputs: Event snapshots and transaction. Output: Inserted rows. Side effects: Appends to activity history. */
export function createActivityEvents(events: NewActivity[], db: DbExecutor = getDb()) {
  return db
    .insert(activityEvents)
    .values(
      events.map((input) => ({
        ...input,
        metadata: { entityType: input.taskId ? "task" : "project", ...input.metadata },
      })),
    )
    .returning();
}
/** Purpose: Append one scoped audit event. Inputs: Actor, entity, event and transaction. Output: Inserted event. Side effects: Writes activity history. */
export async function createActivityEvent(input: NewActivity, db: DbExecutor = getDb()) {
  const [created] = await createActivityEvents([input], db);
  return created;
}

/**
 * Purpose: Read a user's accessible activity timeline.
 * Inputs: User ID and optional cursor timestamp.
 * Output: Activity DTOs and next cursor.
 * Side effects: Reads activity and profile rows.
 */
export async function listActivityForUser(input: {
  userId: string;
  cursor?: string;
  projectId?: string;
  managedOnly?: boolean;
  actorId?: string;
  eventType?: ActivityEventType;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<{ items: ActivityEventDto[]; cursor?: string }> {
  const limit = input.limit ?? 30;
  const cursor = input.cursor ? decodeActivityCursor(input.cursor) : null;
  const rows = await getDb()
    .select({
      id: activityEvents.id,
      actorId: activityEvents.actorId,
      actorHandle: profiles.handle,
      actorDisplayName: profiles.displayName,
      actorAvatarPath: profiles.avatarPath,
      projectId: activityEvents.projectId,
      taskId: activityEvents.taskId,
      taskTitle: tasks.title,
      taskScheduledDate: tasks.scheduledDate,
      taskArchivedAt: tasks.archivedAt,
      metadata: activityEvents.metadata,
      eventType: activityEvents.eventType,
      createdAt: activityEvents.createdAt,
      viewerUserId: projectMemberships.userId,
      taskProjectId: tasks.projectId,
      taskCreatedBy: tasks.createdBy,
      taskAssigneeId: tasks.assigneeId,
    })
    .from(activityEvents)
    .leftJoin(profiles, eq(activityEvents.actorId, profiles.id))
    .leftJoin(
      projectMemberships,
      and(
        eq(projectMemberships.projectId, activityEvents.projectId),
        eq(projectMemberships.userId, input.userId),
      ),
    )
    .leftJoin(
      tasks,
      and(
        eq(activityEvents.taskId, tasks.id),
        sql`${activityEvents.projectId} is not distinct from ${tasks.projectId}`,
      ),
    )
    .where(
      and(
        cursor
          ? or(
              lt(activityEvents.createdAt, cursor.createdAt),
              and(
                eq(activityEvents.createdAt, cursor.createdAt),
                lt(activityEvents.id, cursor.id),
              ),
            )
          : undefined,
        input.managedOnly ? inArray(accessRoleField, [...executiveRoles]) : undefined,
        input.actorId ? eq(activityEvents.actorId, input.actorId) : undefined,
        input.eventType ? eq(activityEvents.eventType, input.eventType) : undefined,
        input.from ? gte(activityEvents.createdAt, new Date(input.from)) : undefined,
        input.to ? lte(activityEvents.createdAt, new Date(input.to)) : undefined,
        input.projectId ? eq(activityEvents.projectId, input.projectId) : undefined,
        or(
          isNotNull(projectMemberships.userId),
          and(isNull(activityEvents.projectId), eq(activityEvents.actorId, input.userId)),
          and(
            isNull(activityEvents.projectId),
            isNull(tasks.projectId),
            or(eq(tasks.createdBy, input.userId), eq(tasks.assigneeId, input.userId)),
          ),
        ),
      ),
    )
    .orderBy(desc(activityEvents.createdAt), desc(activityEvents.id))
    .limit(limit + 1);
  const visibleRows = rows.filter((row) => canViewActivityRow(input.userId, row));
  const avatarUrls = await createProfileAssetUrlMap(
    visibleRows.map((row) => row.actorAvatarPath),
  );
  const items = visibleRows.slice(0, limit).map((row) => ({
    id: row.id,
    actor: row.actorId
      ? {
          id: row.actorId,
          handle: row.actorHandle ?? "unknown",
          displayName: row.actorDisplayName ?? "Unknown user",
          avatarUrl: profileAssetUrl(row.actorAvatarPath, avatarUrls),
        }
      : null,
    projectId: row.projectId,
    taskId: row.taskId,
    task: mapActivityTaskContext(row),
    metadata: Object.fromEntries(
      Object.entries(row.metadata ?? {}).filter(([key]) =>
        ["entityType", "changes", "before", "after"].includes(key),
      ),
    ),
    eventType: row.eventType as ActivityEventType,
    label: humanizeActivity(row.eventType as ActivityEventType, row.metadata),
    createdAt: row.createdAt.toISOString(),
  }));
  // The cursor represents the final row already returned. The next request uses
  // a strict `<` tuple comparison, so using the extra look-ahead row here would
  // skip that row permanently.
  const nextRow = visibleRows.length > limit ? visibleRows[limit - 1] : undefined;
  const next = nextRow ? encodeActivityCursor(nextRow.createdAt, nextRow.id) : undefined;
  return next ? { items, cursor: next } : { items };
}

/**
 * Purpose: Convert the already-authorized task join into activity display context.
 * Inputs: Nullable task identity and display fields selected with an activity row.
 * Output: Complete task context when a joined task exists, otherwise null.
 * Side effects: None.
 */
export function mapActivityTaskContext(row: {
  taskId: string | null;
  taskTitle: string | null;
  taskScheduledDate: string | null;
  taskArchivedAt: Date | null;
}): ActivityEventDto["task"] {
  if (!row.taskId || !row.taskTitle || !row.taskScheduledDate) return null;

  return {
    id: row.taskId,
    title: row.taskTitle,
    scheduledDate: row.taskScheduledDate,
    archivedAt: row.taskArchivedAt?.toISOString() ?? null,
  };
}

/**
 * Purpose: Encode the last delivered activity tuple for stable cursor pagination.
 * Inputs: Activity creation time and UUID.
 * Output: Opaque base64url cursor.
 * Side effects: None.
 */
function encodeActivityCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id }),
    "utf8",
  ).toString("base64url");
}

/**
 * Purpose: Validate and decode an activity pagination cursor.
 * Inputs: Opaque cursor string.
 * Output: Creation time and UUID tuple.
 * Side effects: None.
 * Failure behavior: Throws a typed 400 for malformed or forged cursor shapes.
 */
function decodeActivityCursor(value: string): { createdAt: Date; id: string } {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as {
      createdAt?: string;
      id?: string;
    };
    const id = uuidSchema.safeParse(parsed.id);
    if (!parsed.createdAt || !id.success) {
      throw new Error("invalid cursor fields");
    }
    const date = new Date(parsed.createdAt);
    if (Number.isNaN(date.getTime())) throw new Error("invalid cursor date");
    return { createdAt: date, id: id.data };
  } catch {
    throw new AppError("BAD_REQUEST", 400, "Activity cursor is invalid.");
  }
}

/**
 * Purpose: Apply a final privacy check to an activity row after SQL filtering.
 * Inputs: Current user ID and joined activity visibility fields.
 * Output: True for project membership, own unscoped activity, or an accessible personal task.
 * Side effects: None.
 * Business rule: Private personal-task activity is visible only to its creator/assignee.
 */
export function canViewActivityRow(
  userId: string,
  row: {
    actorId: string | null;
    projectId: string | null;
    viewerUserId: string | null;
    taskProjectId: string | null;
    taskCreatedBy: string | null;
    taskAssigneeId: string | null;
  },
): boolean {
  if (row.viewerUserId === userId) return true;
  if (!row.projectId && row.actorId === userId) return true;
  return (
    !row.projectId &&
    !row.taskProjectId &&
    (row.taskCreatedBy === userId || row.taskAssigneeId === userId)
  );
}

/**
 * Purpose: Convert a stored activity type into user-facing copy.
 * Inputs: Activity event type.
 * Output: Human-readable label.
 * Side effects: None.
 */
export function humanizeActivity(type: ActivityEventType, metadata?: unknown): string {
  const labels: Record<ActivityEventType, string> = {
    PROJECT_CREATED: "created a project",
    PROJECT_UPDATED: "updated a project",
    PROJECT_ARCHIVED: "archived a project",
    MEMBER_INVITED: "invited a member",
    MEMBER_JOINED: "joined a project",
    MEMBER_REMOVED: "removed a member",
    TASK_REORDERED: "reordered a task",
    TASK_REVIEWED: "reviewed a task",
    ATTACHMENT_ADDED: "added an attachment",
    ATTACHMENT_REMOVED: "removed an attachment",
    REWARD_EARNED: "recorded an internal reward",
    TASK_CREATED: "created a task",
    TASK_UPDATED: "updated a task",
    TASK_ASSIGNED: "assigned a task",
    TASK_STARTED: "started a task",
    TASK_COMPLETED: "completed a task",
    TASK_REOPENED: "reopened a task",
    TASK_ARCHIVED: "archived a task",
    TASK_RESTORED: "restored a task",
    GITHUB_CONNECTED: "connected GitHub",
    GITHUB_DISCONNECTED: "disconnected GitHub",
  };
  if (metadata && typeof metadata === "object") {
    const details = metadata as Record<string, unknown>;
    if (
      typeof details.fromStatus === "string" &&
      typeof details.toStatus === "string" &&
      details.fromStatus !== details.toStatus
    )
      return `moved a task from ${details.fromStatus.replaceAll("_", " ")} to ${details.toStatus.replaceAll("_", " ")}${details.reason ? " · " + details.reason : ""}`;
    if (details.changes && typeof details.changes === "object") {
      const fields = Object.keys(details.changes);
      if (fields.length) return `updated ${fields.join(", ")}`;
    }
    if (typeof details.amountToman === "number")
      return `${labels[type]} · ${details.amountToman.toLocaleString()} toman`;
    if (typeof details.label === "string") return `${labels[type]} · ${details.label}`;
  }
  return labels[type];
}
