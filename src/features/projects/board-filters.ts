import { taskPriorities, type TaskDto } from "@/types/domain";
export const initialBoardFilters = {
  status: "",
  assignee: "",
  creator: "",
  priority: "",
  deadline: "",
  completion: "",
  sort: "manual",
};
/** Purpose: Classify a task against its explicit deadline instant. Inputs: Task and clock. Output: Whether it is overdue. Side effects: None. */
export function overdue(task: TaskDto, now: number) {
  return (
    !!task.deadlineAt &&
    task.status !== "DONE" &&
    !task.archivedAt &&
    Date.parse(task.deadlineAt) < now
  );
}
/** Purpose: Apply combined board predicates and a stable order. Inputs: Visible tasks, filters and clock. Output: New ordered task list. Side effects: None. */
export function filterBoard(
  tasks: TaskDto[],
  f: typeof initialBoardFilters,
  now: number,
) {
  const rows = tasks.filter(
    (t) =>
      (!f.status || t.status === f.status) &&
      (!f.assignee ||
        (t.assignee?.id ?? "unassigned") === f.assignee ||
        t.assignees?.some((a) => a.id === f.assignee)) &&
      (!f.creator || t.createdBy.id === f.creator) &&
      (!f.priority || t.priority === f.priority) &&
      (!f.completion || (f.completion === "completed") === (t.status === "DONE")) &&
      (!f.deadline ||
        (f.deadline === "late"
          ? overdue(t, now)
          : f.deadline === "none"
            ? !t.deadlineAt
            : !!t.deadlineAt)),
  );
  return rows.sort((a, b) => {
    let delta = 0;
    switch (f.sort) {
      case "deadline":
        delta = (a.deadlineAt ?? "9999").localeCompare(b.deadlineAt ?? "9999");
        break;
      case "priority":
        delta = taskPriorities.indexOf(b.priority) - taskPriorities.indexOf(a.priority);
        break;
      case "title":
        delta = a.title.localeCompare(b.title);
        break;
      case "assignee":
        delta = (a.assignee?.displayName ?? "").localeCompare(
          b.assignee?.displayName ?? "",
        );
        break;
      case "created":
        break;
      default:
        delta = (a.position ?? 0) - (b.position ?? 0);
    }
    return delta || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
  });
}

/** Purpose: Put only finalized tasks into history. Inputs: Filtered rows. Output: Disjoint board and history. Side effects: None. */
export function splitCompletions(tasks: TaskDto[]) {
  const board: TaskDto[] = [],
    history: TaskDto[] = [];
  for (const task of tasks) {
    if (task.archivedAt) continue;
    if (task.status === "DONE") history.push(task);
    else board.push(task);
  }
  history.sort(
    (a, b) =>
      Date.parse(b.completedAt ?? "1970-01-01") -
        Date.parse(a.completedAt ?? "1970-01-01") || a.id.localeCompare(b.id),
  );
  return { board, history };
}
