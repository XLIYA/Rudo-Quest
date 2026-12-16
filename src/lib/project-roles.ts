import type { ProjectRole } from "@/types/domain";
export const projectRoleLabels: Record<ProjectRole, string> = {
  OWNER: "Project manager",
  SENIOR_MANAGER: "Senior manager",
  ADMIN: "Admin",
  MEMBER: "Member",
  VIEWER: "Viewer",
};
export const executiveRoles = ["OWNER", "SENIOR_MANAGER"] as const;
/** Purpose: Identify project-level report and reopening access. Inputs: Membership role. Output: Access flag. Side effects: None. */
export function hasExecutiveAccess(role?: string | null) {
  return executiveRoles.some((value) => value === role);
}
/** Purpose: Identify roles that manage tasks and settings. Inputs: Project role. Output: Manager flag. Side effects: None. */
export function isProjectManager(role?: string | null) {
  return role === "ADMIN" || hasExecutiveAccess(role);
}
/** Purpose: Restrict elevated role changes to the owner. Inputs: Actor and target roles. Output: Editable membership flag. Side effects: None. */
export function canManageRole(actor: ProjectRole, target: ProjectRole) {
  return (
    target !== "OWNER" &&
    (actor === "OWNER" || (isProjectManager(actor) && !isProjectManager(target)))
  );
}
