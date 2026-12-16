"use client";
import { ProjectHealthBadge, projectHealth } from "../projects/project-progress";
import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  Activity,
  Users,
  RotateCcw,
  SlidersHorizontal,
  ChartNoAxesCombined,
  ArrowUpRight,
} from "lucide-react";
import { apiGet } from "@/lib/api/client";
import type { ActivityPageDto } from "@/types/domain";
import {
  ActivityFilters,
  activityParams,
  emptyActivityFilters,
} from "@/components/shared/activity-filters";
import { ActivityFeedItem } from "@/components/shared/activity-feed-item";
import { BoundedCardList } from "@/components/shared/bounded-card-list";
import { AppPanel, MetricGrid } from "@/components/ui/app-panel";
import { AppDisclosure } from "@/components/ui/app-disclosure";
import { AppSelect } from "@/components/ui/app-select";
import { AppProgress } from "@/components/ui/app-progress";
import { AppSkeleton } from "@/components/ui/app-skeleton";
import { AppButton } from "@/components/ui/app-button";
import { AppPagination } from "@/components/ui/app-pagination";
import { AppEmptyState } from "@/components/ui/app-empty-state";
type Member = {
  projectId: string;
  project: string;
  memberId: string | null;
  member: string | null;
};
type Group = Member & {
  secondary?: boolean;
  total: number;
  completed: number;
  active: number;
  review: number;
  finalApproval: number;
  overdue: number;
  archived: number;
};
type Report = { workload: Group[]; members: Member[]; activity: ActivityPageDto };

function summarize(rows: Group[]) {
  const groups = new Map<
    string,
    { total: Group; team: Group[]; members: Map<string | null, Group> }
  >();
  for (const row of rows) {
    const empty = {
      ...row,
      total: 0,
      completed: 0,
      active: 0,
      review: 0,
      finalApproval: 0,
      overdue: 0,
      archived: 0,
    };
    const group = groups.get(row.projectId) ?? {
      total: { ...empty },
      team: [] as Group[],
      members: new Map<string | null, Group>(),
    };
    groups.set(row.projectId, group);
    const member = group.members.get(row.memberId) ?? empty;
    if (!group.members.has(row.memberId)) {
      group.members.set(row.memberId, member);
      group.team.push(member);
    }
    for (const key of [
      "total",
      "completed",
      "active",
      "review",
      "finalApproval",
      "overdue",
      "archived",
    ] as const) {
      member[key] += row[key];
      if (!row.secondary) group.total[key] += row[key];
    }
  }
  return Array.from(groups.values()).sort(
    (a, b) =>
      b.total.overdue - a.total.overdue ||
      b.total.review + b.total.finalApproval - a.total.review - a.total.finalApproval ||
      b.total.total - a.total.total,
  );
}

function WorkloadCard({
  total,
  team,
  expanded,
  linked,
}: {
  total: Group;
  team: Group[];
  expanded: boolean;
  linked: boolean;
}) {
  const percent = total.total ? Math.round((total.completed * 100) / total.total) : 0;
  const breakdown = (
    <div className="grid gap-3">
      {team
        .filter((m) => m.total || m.archived)
        .map((m) => (
          <div
            key={m.memberId ?? "unassigned"}
            className="grid gap-1 border-t border-border pt-3"
          >
            <div className="flex items-center justify-between gap-2 text-sm">
              <strong dir="auto" className="truncate">
                {m.member ?? "Unassigned"}
              </strong>
              <span className="shrink-0 font-mono">
                {m.completed}/{m.total}
              </span>
            </div>
            <AppProgress
              value={m.total ? (m.completed * 100) / m.total : 0}
              label={(m.member ?? "Unassigned") + " completion"}
              className="bg-surface"
            />
            <p className="text-xs text-text-secondary">
              {m.active} in progress · {m.review} in review · {m.finalApproval} awaiting
              final approval · {m.overdue} overdue
            </p>
          </div>
        ))}
      {!total.total && !total.archived && (
        <p className="text-sm">No tasks in this selection.</p>
      )}
    </div>
  );
  return (
    <article className="neo-tile grid grid-cols-1 gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        {linked ? (
          <Link
            prefetch={false}
            href={`/projects/${total.projectId}`}
            className="inline-flex min-w-0 items-center gap-2 font-bold hover:text-brand"
          >
            <span className="truncate" dir="auto">
              {total.project}
            </span>
            <ArrowUpRight className="size-4 shrink-0" />
          </Link>
        ) : (
          <h3 className="font-bold" dir="auto">
            {total.project}
          </h3>
        )}
        <span className="shrink-0 font-mono font-bold">{percent}%</span>
      </div>
      <AppProgress
        value={percent}
        label={total.project + " completion"}
        className="h-3 border border-border bg-surface"
        indicatorClassName={percent === 100 ? "bg-success" : "bg-brand"}
      />
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <ProjectHealthBadge health={projectHealth(total)} />
        <span>
          {total.completed}/{total.total} done
        </span>
        <span className="text-info">{total.active} in progress</span>
        <span className="text-warning">{total.review} in review</span>
        <span className="text-violet">{total.finalApproval} awaiting final approval</span>
        <span className="text-error">{total.overdue} overdue</span>
        <span className="text-text-secondary">{total.archived} archived</span>
      </div>
      {expanded ? (
        breakdown
      ) : (
        <AppDisclosure label="Member workload">{breakdown}</AppDisclosure>
      )}
    </article>
  );
}
/** Purpose: Compare authorized project workloads and inspect activity.
 * Inputs: Optional fixed project. Output: Workload and activity panels.
 * Side effects: Fetches scoped reports and older event pages.
 */
export function ExecutiveDashboard({
  projectId,
  projects = [],
}: {
  projectId?: string;
  projects?: { id: string; title: string }[];
}) {
  const [selected, setSelected] = useState("");
  const [filters, setFilters] = useState(emptyActivityFilters);
  const scope = projectId ?? selected;
  const panelLayout = projectId
    ? {}
    : {
        className: "lg:h-full lg:overflow-hidden",
        bodyClassName: "lg:flex-1 lg:grid-rows-[minmax(0,1fr)]",
      };
  const listLayout = projectId
    ? "max-h-[34rem]"
    : "max-h-[34rem] lg:h-full lg:max-h-none";
  const params = activityParams({ ...filters, projectId: scope });
  const query = useInfiniteQuery({
    queryKey: ["executive", params],
    initialPageParam: "",
    queryFn: ({ signal, pageParam }) => {
      const search = new URLSearchParams(params);
      if (pageParam) search.set("cursor", pageParam);
      return apiGet<Report>("/api/dashboard/executive?" + search, signal);
    },
    getNextPageParam: (page) => page.activity.cursor,
  });
  const first = query.data?.pages[0];
  const rows = first?.workload ?? [];
  const choices = first?.members ?? [];
  const members = new Map(
    choices
      .filter((c) => c.memberId && (!scope || c.projectId === scope))
      .map((c) => [c.memberId!, c.member ?? "Member"]),
  );
  const ordered = summarize(rows);
  const sum = (field: "total" | "completed" | "review" | "finalApproval" | "overdue") =>
    ordered.reduce((total, group) => total + group.total[field], 0);
  const events = query.data?.pages.flatMap((page) => page.activity.items) ?? [];
  const isFiltered = Object.values(filters).some(Boolean);
  return (
    <section
      aria-label="Management overview"
      className={
        "grid min-h-0 min-w-0 grid-cols-1 gap-4 pb-2" +
        (!projectId ? " lg:grid-rows-[auto_auto_minmax(0,1fr)]" : "")
      }
    >
      <div className="app-card grid min-w-0 grid-cols-1 items-start gap-3 p-4 lg:max-h-[32dvh] lg:overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ChartNoAxesCombined className="size-5 text-brand" />
            {projectId ? "Team overview" : "Management overview"}
          </h2>
          {!projectId && (
            <AppSelect
              className="w-full sm:w-72"
              hideLabel
              label="Project"
              value={selected}
              onValueChange={(value) => {
                setSelected(value);
                setFilters({ ...filters, actorId: "" });
              }}
              options={[
                { value: "", label: "All managed projects" },
                ...projects.map(({ id, title }) => ({ value: id, label: title })),
              ]}
            />
          )}
        </div>
        <AppDisclosure
          label={
            <>
              <SlidersHorizontal className="size-4" />
              Filters{isFiltered ? " · Active" : ""}
            </>
          }
          triggerClassName="border border-border bg-surface-muted px-3"
        >
          <ActivityFilters
            value={filters}
            onChange={setFilters}
            members={Array.from(members, ([value, label]) => ({ value, label }))}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-text-secondary">
              Workload uses assignment and creation dates. Activity uses the actor, event
              and event date.
            </p>
            <AppButton
              size="sm"
              variant="secondary"
              onClick={() => setFilters(emptyActivityFilters)}
            >
              <RotateCcw className="size-4" />
              Reset filters
            </AppButton>
          </div>
        </AppDisclosure>
      </div>
      {query.isPending ? (
        <AppSkeleton className="h-52" />
      ) : query.isError ? (
        <AppEmptyState
          title="Report unavailable"
          description="Could not load management data."
          action={<AppButton onClick={() => void query.refetch()}>Retry</AppButton>}
        />
      ) : !rows.length ? (
        <AppEmptyState
          title="No managed projects"
          description="This report is available to project managers and senior managers."
        />
      ) : (
        <>
          <MetricGrid
            items={[
              {
                label: "Total tasks",
                value: sum("total"),
                tone: "bg-info-soft text-info border-info/40",
              },
              {
                label: "Completed",
                value: sum("completed"),
                tone: "bg-success-soft text-success border-success/40",
              },
              {
                label: "Awaiting approval",
                value: sum("review") + sum("finalApproval"),
                tone: "bg-warning-soft text-warning border-warning/40",
              },
              {
                label: "Overdue",
                value: sum("overdue"),
                tone: "bg-error-soft text-error border-error/40",
              },
            ]}
          />
          <div className="grid min-h-0 min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
            <AppPanel
              {...panelLayout}
              title={scope ? "Member workload" : "Project workload"}
              icon={<Users className="size-5" />}
            >
              <BoundedCardList label="Workload" className={listLayout}>
                {ordered.map((group) => (
                  <WorkloadCard
                    key={group.total.projectId}
                    {...group}
                    expanded={!!scope}
                    linked={!projectId}
                  />
                ))}
              </BoundedCardList>
            </AppPanel>
            <AppPanel
              {...panelLayout}
              title="Recent activity"
              icon={<Activity className="size-5" />}
            >
              <BoundedCardList label="Management activity" className={listLayout}>
                {events.map((event) => (
                  <ActivityFeedItem key={event.id} event={event} />
                ))}
                {!events.length && (
                  <p className="text-sm text-text-secondary">
                    No activity for these filters.
                  </p>
                )}
                <AppPagination
                  hasNext={!!query.hasNextPage}
                  pending={query.isFetchingNextPage}
                  label="Older activity"
                  pendingLabel="Loading activity…"
                  onNext={() => void query.fetchNextPage()}
                />
              </BoundedCardList>
            </AppPanel>
          </div>
        </>
      )}
    </section>
  );
}
