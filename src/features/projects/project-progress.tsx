import type { ProjectSummary } from "@/types/domain";
/** Purpose: Summarize durable project counts. Inputs: Server project summary. Output: Progress and health indicator. Side effects: None. */
export function projectProgress(project: ProjectSummary) {
  const completed = project.completedCount ?? 0,
    total = project.openTaskCount + completed;
  return {
    completed,
    total,
    percent: total ? Math.round((completed * 100) / total) : 0,
    health: project.archivedAt
      ? "Archived"
      : projectHealth({
          total,
          completed,
          overdue: project.overdueCount,
          review: project.reviewCount,
          finalApproval: project.finalApprovalCount,
        }),
  };
}
/** Purpose: Show completion, workload distribution and health. Inputs: Project counts. Output: Accessible progress chart. Side effects: None. */
export function ProjectProgress({ project }: { project: ProjectSummary }) {
  const { completed, total, percent, health } = projectProgress(project);
  const counts = [
    [
      "To do",
      project.openTaskCount -
        (project.reviewCount ?? 0) -
        (project.finalApprovalCount ?? 0) -
        (project.inProgressCount ?? 0),
      "var(--text-tertiary)",
    ],
    ["In progress", project.inProgressCount ?? 0, "var(--brand)"],
    ["Pending review", project.reviewCount ?? 0, "var(--warning)"],
    ["Awaiting final approval", project.finalApprovalCount ?? 0, "var(--violet)"],
    ["Done", completed, "var(--success)"],
  ] as const;
  return (
    <section
      aria-label="Project overview"
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-4 p-1"
    >
      <div
        role="img"
        aria-label={percent + "% completed"}
        className="grid size-20 place-items-center rounded-full"
        style={{
          background: `conic-gradient(var(--brand) ${percent}%,var(--surface-muted) 0)`,
        }}
      >
        <span className="grid size-16 place-items-center rounded-full bg-surface font-mono">
          {percent}%
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="font-semibold">{health}</h2>
        <p className="text-sm text-text-secondary">
          {total} tasks · {project.overdueCount ?? 0} overdue
        </p>
        <div
          className="my-2 flex h-2 overflow-hidden rounded-full bg-surface-muted"
          aria-hidden="true"
        >
          {counts.map(([name, count, color]) => (
            <i
              key={name}
              style={{
                width: `${total ? (count * 100) / total : 0}%`,
                background: color,
              }}
            />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {counts.map(([name, count, color]) => (
            <li key={name}>
              <span
                className="mr-1 inline-block size-2 rounded-full"
                style={{ background: color }}
              />
              {name} {count}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Purpose: Describe current project health. Inputs: Workload counts. Output: Prioritized health label. Side effects: None. */
export function projectHealth({
  total,
  completed,
  overdue,
  review,
  finalApproval,
}: {
  total: number;
  completed: number;
  overdue?: number;
  review?: number;
  finalApproval?: number;
}) {
  return !total
    ? "No tasks"
    : overdue
      ? "At risk"
      : review || finalApproval
        ? "Awaiting review"
        : completed === total
          ? "Complete"
          : "On track";
}
/** Purpose: Mark project health. Inputs: Derived health label. Output: Themed badge. Side effects: None. */
export function ProjectHealthBadge({ health }: { health: string }) {
  return (
    <span
      className={
        "rounded-md border border-current/20 px-2 py-1 text-xs font-semibold " +
        (health === "At risk"
          ? "bg-error-soft text-error"
          : health === "Complete"
            ? "bg-success-soft text-success"
            : health === "Awaiting review"
              ? "bg-warning-soft text-warning"
              : "bg-info-soft text-info")
      }
    >
      {health}
    </span>
  );
}
