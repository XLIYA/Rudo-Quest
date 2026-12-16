import type { ProjectRole } from "@/types/domain";
export const projectRoleLabels: Record<ProjectRole, string> = {
  OWNER: "Project manager",
  SENIOR_MANAGER: "Senior manager",
  TECH_LEAD: "Tech lead",
  ADMIN: "Admin",
  MEMBER: "Member",
  VIEWER: "Viewer",
};
/** Purpose: Resolve permissions for the signed-in viewer only.
 * Inputs: The viewer's own project summary. Output: Access level for UI controls.
 * Side effects: None. Always display the actual project role on member rows.
 */
export function projectAccessRole(project?: { role: ProjectRole; isAppAdmin?: boolean }) {
  return project?.isAppAdmin ? "OWNER" : project?.role;
}
export const executiveRoles = ["OWNER", "SENIOR_MANAGER"] as const;
/** Purpose: Identify project-level report and reopening access. Inputs: Membership role. Output: Access flag. Side effects: None. */
export function hasExecutiveAccess(role?: string | null) {
  return executiveRoles.some((value) => value === role);
}
/** Purpose: Identify roles that manage tasks and settings. Inputs: Project role. Output: Manager flag. Side effects: None. */
export function isProjectManager(role?: string | null) {
  return role === "ADMIN" || hasExecutiveAccess(role);
}
/** Purpose: Gate both review steps. Inputs: Project membership. Output: Approval access. Side effects: None. */
export function canApproveProjectTask(role?: string | null) {
  return role === "TECH_LEAD" || hasExecutiveAccess(role);
}
/** Purpose: Restrict changes to elevated project roles. Inputs: Actor and target roles. Output: Editable membership flag. Side effects: None. */
export function canManageRole(actor: ProjectRole, target: ProjectRole) {
  if (target === "TECH_LEAD") return hasExecutiveAccess(actor);
  return (
    target !== "OWNER" &&
    (actor === "OWNER" || (isProjectManager(actor) && !isProjectManager(target)))
  );
}
