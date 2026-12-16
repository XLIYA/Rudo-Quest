import {
  executiveWorkload,
  executiveMembers,
  type DashboardAggregate,
  getDashboardAggregate,
  getDashboardHeatmap,
} from "@/server/repositories/dashboard-repository";
import { listActivityForUser } from "@/server/repositories/activity-repository";
import type { activityFiltersSchema } from "@/lib/validation/dashboard";
import type { z } from "zod";

/**
 * Purpose: Return dashboard aggregates for the authenticated user.
 * Inputs: User ID, validated date range, optional heatmap-only view and server-read profile timezone.
 * Output: Dashboard aggregate or its heatmap projection.
 * Side effects: Reads repositories.
 */
export async function getDashboard(
  userId: string,
  from: string,
  to: string,
  view?: "heatmap",
  profileTimeZone?: string,
): Promise<DashboardAggregate | Pick<DashboardAggregate, "heatmap">> {
  if (view === "heatmap") return getDashboardHeatmap(userId);
  return getDashboardAggregate({ userId, from, to, profileTimeZone });
}

/** Purpose: Read workload and activity for projects managed by this viewer. Inputs: Viewer and validated filters. Output: Workload groups and an activity page. Side effects: Reads scoped aggregates, members and activity. */
export async function getExecutiveDashboard(
  userId: string,
  filters: z.infer<typeof activityFiltersSchema>,
) {
  const [workload, members, activity] = await Promise.all([
    filters.cursor ? [] : executiveWorkload(userId, filters),
    filters.cursor ? [] : executiveMembers(userId, filters.projectId),
    listActivityForUser({ ...filters, userId, managedOnly: true }),
  ]);
  return { workload, members, activity };
}

/** Purpose: Read authorized project and personal activity. Inputs: Viewer and validated filters. Output: One cursor page. Side effects: Reads the activity repository. */
export function getActivity(
  userId: string,
  filters: z.infer<typeof activityFiltersSchema>,
) {
  return listActivityForUser({ ...filters, userId });
}
