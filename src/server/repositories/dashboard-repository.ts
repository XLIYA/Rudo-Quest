import { assignedTo } from "./assignment-fields";
import { executiveRoles } from "@/lib/project-roles";
import { alias } from "drizzle-orm/pg-core";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { projects, projectMemberships, tasks as taskTable, profiles } from "@/db/schema";
import { addDays, format, subDays } from "date-fns";
import { listProjectSummaries } from "@/server/repositories/project-repository";
import {
  listCompletionCounts,
  listDashboardTasks,
} from "@/server/repositories/task-repository";
import { calculateCompletionStreak, getDateInTimeZone } from "@/lib/utils/dates";
import { findProfileById } from "@/server/repositories/profile-repository";

export type DashboardAggregate = {
  today: {
    overdue: Awaited<ReturnType<typeof listDashboardTasks>>;
    tasks: Awaited<ReturnType<typeof listDashboardTasks>>;
  };
  weeklyProgress: {
    completed: number;
    total: number;
    percent: number;
    days: { date: string; completed: number; total: number }[];
  };
  heatmap: {
    days: { date: string; count: number }[];
    streak: number;
  };
  projects: Awaited<ReturnType<typeof listProjectSummaries>>;
};

/**
 * Purpose: Build dashboard aggregates server-side.
 * Inputs: User ID and requested date range.
 * Output: Dashboard widgets without exposing unnecessary raw analytics inputs.
 * Side effects: Reads tasks and projects.
 */
export async function getDashboardAggregate(input: {
  userId: string;
  from: string;
  to: string;
}): Promise<DashboardAggregate> {
  const profile = await findProfileById(input.userId);
  const today = getDateInTimeZone(new Date(), profile?.timeZone ?? "UTC");
  const yesterday = format(subDays(new Date(`${today}T00:00:00.000Z`), 1), "yyyy-MM-dd");
  const [tasks, overdue, heatmapDays, projectSummaries] = await Promise.all([
    listDashboardTasks({ userId: input.userId, from: input.from, to: input.to }),
    listDashboardTasks({
      userId: input.userId,
      to: yesterday,
      overdueOnly: true,
      incompleteOnly: true,
    }),
    listCompletionCounts({
      userId: input.userId,
      from: format(subDays(new Date(`${today}T00:00:00.000Z`), 364), "yyyy-MM-dd"),
      to: today,
      timeZone: profile?.timeZone ?? "UTC",
    }),
    listProjectSummaries({ userId: input.userId, archived: "active" }),
  ]);
  const todayTasks = tasks.filter(
    (task) => task.scheduledDate === today && task.status !== "DONE",
  );
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    format(addDays(new Date(`${input.from}T00:00:00.000Z`), index), "yyyy-MM-dd"),
  );
  const days = weekDays.map((date) => {
    const dayTasks = tasks.filter((task) => task.scheduledDate === date);
    return {
      date,
      completed: dayTasks.filter((task) => task.status === "DONE").length,
      total: dayTasks.length,
    };
  });
  const completed = days.reduce((sum, day) => sum + day.completed, 0);
  const total = days.reduce((sum, day) => sum + day.total, 0);
  return {
    today: {
      overdue,
      tasks: todayTasks.filter((task) => !overdue.some((late) => late.id === task.id)),
    },
    weeklyProgress: {
      completed,
      total,
      percent: total ? Math.round((completed / total) * 100) : 0,
      days,
    },
    heatmap: {
      days: heatmapDays,
      streak: calculateCompletionStreak(heatmapDays, today),
    },
    projects: projectSummaries
      .sort(
        (left, right) =>
          right.completedThisWeek - left.completedThisWeek ||
          right.openTaskCount - left.openTaskCount ||
          left.title.localeCompare(right.title),
      )
      .slice(0, 4),
  };
}

/** Purpose: Aggregate managed projects and assignees by task creation cohort. Inputs: Viewer and optional scope. Output: Grouped workload and deadline counts. Side effects: Reads project memberships, tasks and profiles. */
export async function executiveWorkload(
  userId: string,
  filters: { projectId?: string; actorId?: string; from?: string; to?: string },
) {
  const tasks = taskTable;
  const secondary = filters.actorId
    ? sql<boolean>`false`
    : sql<boolean>`coalesce(${profiles.id}<>${tasks.assigneeId},false)`;
  return getDb()
    .select({
      projectId: projects.id,
      project: projects.title,
      memberId: profiles.id,
      secondary,
      member: profiles.displayName,
      total: sql<number>`count(${tasks.id}) filter(where ${tasks.archivedAt} is null)::int`,
      completed: sql<number>`count(*) filter(where ${tasks.archivedAt} is null and ${tasks.status}='DONE')::int`,
      active: sql<number>`count(*) filter(where ${tasks.archivedAt} is null and ${tasks.status}='IN_PROGRESS')::int`,
      review: sql<number>`count(*) filter(where ${tasks.archivedAt} is null and ${tasks.status}='PENDING_REVIEW')::int`,
      overdue: sql<number>`count(*) filter(where ${tasks.archivedAt} is null and ${tasks.status}<>'DONE' and ${tasks.deadlineAt}<now())::int`,
      archived: sql<number>`count(*) filter(where ${tasks.archivedAt} is not null)::int`,
    })
    .from(projectMemberships)
    .innerJoin(projects, eq(projects.id, projectMemberships.projectId))
    .leftJoin(
      tasks,
      and(
        eq(tasks.projectId, projects.id),
        isNull(tasks.parentTaskId),
        filters.actorId ? assignedTo(filters.actorId) : undefined,
        filters.from ? gte(tasks.createdAt, new Date(filters.from)) : undefined,
        filters.to ? lte(tasks.createdAt, new Date(filters.to)) : undefined,
      ),
    )
    .leftJoin(
      profiles,
      filters.actorId
        ? sql`${profiles.id}=${filters.actorId} and ${tasks.id} is not null`
        : sql`${profiles.id}=${tasks.assigneeId} or ${profiles.id}=any(${tasks.additionalAssigneeIds})`,
    )
    .where(
      and(
        eq(projectMemberships.userId, userId),
        inArray(projectMemberships.role, [...executiveRoles]),
        filters.projectId ? eq(projects.id, filters.projectId) : undefined,
      ),
    )
    .groupBy(
      projects.id,
      profiles.id,
      profiles.displayName,
      ...(filters.actorId ? [] : [secondary]),
    )
    .orderBy(projects.title, profiles.displayName);
}

/** Purpose: List all members available to a manager's filters, including those without assignments. Inputs: Viewer and optional project. Output: Project and member labels. Side effects: Performs one membership-scoped read. */
export async function executiveMembers(userId: string, projectId?: string) {
  const members = alias(projectMemberships, "report_members");
  return getDb()
    .select({
      projectId: projects.id,
      project: projects.title,
      memberId: members.userId,
      member: profiles.displayName,
    })
    .from(projectMemberships)
    .innerJoin(projects, eq(projects.id, projectMemberships.projectId))
    .innerJoin(members, eq(members.projectId, projects.id))
    .innerJoin(profiles, eq(profiles.id, members.userId))
    .where(
      and(
        eq(projectMemberships.userId, userId),
        inArray(projectMemberships.role, [...executiveRoles]),
        projectId ? eq(projects.id, projectId) : undefined,
      ),
    )
    .orderBy(projects.title, profiles.displayName);
}
