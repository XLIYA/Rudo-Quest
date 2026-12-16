import { sql } from "drizzle-orm";
import { tasks, projectMemberships, projects } from "@/db/schema";
import type { ProfileSummary, ProjectRole } from "@/types/domain";
export const adminField = sql<boolean>`exists (select 1 from application_admins aa where aa.user_id=${projectMemberships.userId})`;
// Use only for authorization against the viewer's joined membership, never for public roles.
export const accessRoleField = sql<ProjectRole>`case when ${adminField} then 'OWNER' else ${projectMemberships.role} end`;
export const collaboratorFields = {
  isAppAdmin: adminField,
  projectArchivedAt: projects.archivedAt,
  collaborators: sql<
    ProfileSummary[]
  >`coalesce((select json_agg(json_build_object('id',p.id,'handle',p.handle,'displayName',p.display_name,'avatarUrl',null) order by a.n) from unnest(${tasks.additionalAssigneeIds}) with ordinality a(id,n) join profiles p on p.id=a.id),'[]'::json)`,
};
/** Purpose: Match all assigned members. Inputs: User ID. Output: Indexed SQL filter. Side effects: None. */
export function assignedTo(user: string) {
  return sql`(${tasks.assigneeId}=${user} or ${tasks.additionalAssigneeIds} @> array[${user}::uuid])`;
}
