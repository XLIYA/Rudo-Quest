import {
  executiveWorkload,
  executiveMembers,
} from "@/server/repositories/dashboard-repository";
import { listActivityForUser } from "@/server/repositories/activity-repository";
import type { activityFiltersSchema } from "@/lib/validation/dashboard";
import type { z } from "zod";
import { getDashboardAggregate } from "@/server/repositories/dashboard-repository";

/**
 * Purpose: Return dashboard aggregates for the authenticated user.
 * Inputs: User ID and validated date range.
 * Output: Dashboard aggregate DTO.
 * Side effects: Reads repositories.
 */
export async function getDashboard(userId: string, from: string, to: string) {
  return getDashboardAggregate({ userId, from, to });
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
