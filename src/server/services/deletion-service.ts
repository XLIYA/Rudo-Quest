import { runDbTransaction } from "@/lib/db/client";
import { AppError } from "@/lib/api/errors";
import { hasExecutiveAccess } from "@/lib/project-roles";
import { lockRewardAccess } from "@/server/repositories/task-reward-repository";
import { deleteScope } from "@/server/repositories/deletion-repository";
import { removeTaskAttachmentObject } from "@/server/task-attachments";
import { getVisibleTask } from "./task-service";

/** Purpose: Permanently remove a confirmed project or project task. Inputs: Authenticated actor and target. Output: Deletion receipt. Side effects: Rechecks access under lock, deletes records and cleans private storage. */
export async function permanentlyDelete(
  user: string,
  target: { projectId: string } | { id: string; version: number },
) {
  const task = "id" in target ? target : undefined;
  const projectId =
    "projectId" in target
      ? target.projectId
      : (await getVisibleTask(user, target.id)).projectId;
  if (!projectId) throw new AppError("FORBIDDEN", 403, "Project tasks only.");
  const paths = await runDbTransaction(async (tx) => {
    const access = await lockRewardAccess(user, projectId, tx);
    if (
      !access ||
      (task
        ? access.archivedAt || (!access.isAppAdmin && access.role !== "SENIOR_MANAGER")
        : !hasExecutiveAccess(access.role))
    )
      throw new AppError("FORBIDDEN", 403, "You cannot delete this item.");
    const paths = await deleteScope(tx, projectId, task);
    if (!paths) throw new AppError("CONFLICT", 409, "Task changed. Refresh and retry.");
    return paths;
  });
  for (let i = 0; i < paths.length; i += 8)
    await Promise.allSettled(paths.slice(i, i + 8).map(removeTaskAttachmentObject));
  return { deleted: true };
}
