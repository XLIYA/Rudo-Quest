import type { TaskDto } from "@/types/domain";

/** Purpose: Resolve one forward action across task surfaces. Inputs: Current task.
 * Output: Action label and versioned mutation parameters. Side effects: None. */
export function taskStep(task: Pick<TaskDto, "projectId" | "status">) {
  if (task.status === "DONE")
    return { label: "Reopen", mutation: { action: "reopen" } } as const;
  if (!task.projectId)
    return { label: "Complete", mutation: { action: "complete" } } as const;
  if (task.status === "COMPLETE")
    return { label: "Mark done", mutation: { action: "complete" } } as const;
  if (task.status === "PENDING_REVIEW")
    return {
      label: "Approve task",
      mutation: { action: "move", body: { status: "COMPLETE" } },
    } as const;
  return { label: "Submit for review", mutation: { action: "pending_review" } } as const;
}
