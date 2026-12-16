import Link from "next/link";
import type { Route } from "next";
import { ProjectHealthBadge, projectProgress } from "./project-progress";
import { getProjectColor } from "@/lib/theme/project-colors";
import { ProjectIconGlyph } from "./project-pickers";
import { AppProgress } from "@/components/ui/app-progress";
import { LinkPendingIndicator } from "@/components/shared/link-pending-indicator";
import { BidiText } from "@/components/shared/bidi-text";
import type { ProjectSummary } from "@/types/domain";
/**
 * Purpose: Render one project card.
 * Inputs: Project summary.
 * Output: Accessible link card.
 * Side effects: None.
 */
export function ProjectCard({
  project,
  compact = false,
}: {
  project: ProjectSummary;
  compact?: boolean;
}) {
  const { completed, total, percent, health } = projectProgress(project);
  const color = getProjectColor(project.colorKey);
  return (
    <Link
      prefetch={false}
      href={`/projects/${project.id}` as Route}
      className={
        compact
          ? "neo-tile relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 p-3 hover:border-brand"
          : "app-card relative grid min-w-0 grid-cols-1 grid-rows-[auto_3.5rem_auto_auto_auto] gap-3 p-4 transition-colors hover:border-brand hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-brand"
      }
    >
      <div className={compact ? "row-span-2" : "flex items-center justify-between gap-3"}>
        <span
          className="flex size-11 items-center justify-center rounded-md"
          style={{ background: color.soft, color: color.text }}
        >
          <ProjectIconGlyph iconKey={project.iconKey} className="size-5" />
        </span>
        {!compact && <ProjectHealthBadge health={health} />}
      </div>
      <h2
        title={project.title}
        className={
          compact
            ? "truncate font-bold"
            : "line-clamp-2 text-lg font-bold leading-7 [overflow-wrap:anywhere]"
        }
      >
        <BidiText>{project.title}</BidiText>
      </h2>
      {compact ? (
        <p className="text-xs text-text-secondary">
          {project.openTaskCount} open · {project.completedThisWeek} completed this week
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-2 rounded-md bg-surface-muted/75 p-3 min-[480px]:grid-cols-4 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["Total", total],
              ["Open", project.openTaskCount],
              ["Completed", completed],
              ["Overdue", project.overdueCount ?? 0],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-text-secondary">{k}</dt>
              <dd className="font-mono">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {!compact && <p className="text-xs font-bold">{percent}% complete</p>}
      <AppProgress
        value={percent}
        label={`${project.title} completion`}
        className={
          compact ? "col-span-full bg-surface" : "mb-1 h-2.5 border border-border"
        }
      />
      <LinkPendingIndicator />
    </Link>
  );
}
