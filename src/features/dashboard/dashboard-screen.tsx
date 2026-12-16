"use client";
import { taskStep } from "@/lib/task-workflow";

import { addDays, format, parseISO } from "date-fns";
import { AppPanel } from "@/components/ui/app-panel";
import { AppSwitcher } from "@/components/ui/app-switcher";
import { hasExecutiveAccess, projectAccessRole } from "@/lib/project-roles";
import { ProjectCard } from "../projects/project-card";
import {
  CalendarCheck,
  ChartColumn,
  Activity,
  FolderKanban,
  LayoutDashboard,
  ChartNoAxesCombined,
} from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { useQuery } from "@tanstack/react-query";
import type { ProfileDto, ProjectSummary, TaskDto } from "@/types/domain";
import { AppEmptyState } from "@/components/ui/app-empty-state";
import { AppButton } from "@/components/ui/app-button";
import { AppSkeleton } from "@/components/ui/app-skeleton";
import { ActivityHeatmap } from "@/components/shared/activity-heatmap";
import { BoundedCardList } from "@/components/shared/bounded-card-list";
import { ProgressiveRows } from "@/components/shared/progressive-rows";
import { PageHeader } from "@/components/shared/page-header";
import { BidiText } from "@/components/shared/bidi-text";
import { TaskRow } from "@/components/ui/task-row";
import { useTaskMutation } from "@/features/tasks/task-hooks";
import { getDateInTimeZone, getMondayWeekStart } from "@/lib/utils/dates";
import dynamic from "next/dynamic";

import { TaskDetailSheet } from "@/components/ui/lazy-task-sheets";
import { useOnline } from "@/hooks/use-online";
import { useState } from "react";
import Link from "next/link";

type DashboardData = {
  today: {
    overdue: TaskDto[];
    tasks: TaskDto[];
  };

  weeklyProgress: {
    completed: number;
    total: number;
    percent: number;
    days: {
      date: string;
      completed: number;
      total: number;
    }[];
  };

  heatmap: {
    days: {
      date: string;
      count: number;
    }[];
    streak: number;
  };

  projects: ProjectSummary[];
  managedProjects?: { id: string; title: string }[];
};

const ExecutiveDashboard = dynamic(
  () => import("./executive-dashboard").then((m) => m.ExecutiveDashboard),
  { loading: () => <AppSkeleton className="h-52" /> },
);
/**
 * Purpose: Render the four useful dashboard widgets.
 * Inputs: Optional server snapshot keyed by week.
 * Output: Dashboard UI backed by server aggregates.
 * Side effects: Fetches dashboard data and mutates tasks through hooks.
 */
export function DashboardScreen({
  initial,
}: {
  initial?: { from: string; data: DashboardData };
}) {
  const [management, setManagement] = useState(false);
  const profile = useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => apiGet<ProfileDto>("/api/me", signal),
  });

  const timeZone =
    profile.data?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const todayDate = getDateInTimeZone(new Date(), timeZone);

  const from = getMondayWeekStart(parseISO(todayDate));

  const to = format(addDays(parseISO(from), 6), "yyyy-MM-dd");

  const query = useQuery({
    queryKey: queryKeys.dashboard(from, to),
    initialData: initial?.from === from ? initial.data : undefined,
    queryFn: ({ signal }) =>
      apiGet<DashboardData>(`/api/dashboard?from=${from}&to=${to}`, signal),
  });

  const panelLayout =
    "lg:[contain:size] lg:[@media(max-height:820px)]:gap-2 lg:[@media(max-height:820px)]:p-3";
  const taskMutation = useTaskMutation(from);

  const online = useOnline();

  const [selectedTask, setSelectedTask] = useState<TaskDto | null>(null);

  if (query.isLoading) {
    return <DashboardSkeleton />;
  }

  if (query.isError || !query.data) {
    return (
      <main className="mx-auto grid max-w-7xl gap-4 px-4 py-5 sm:px-5 md:p-8">
        <AppEmptyState
          title="Dashboard unavailable"
          description="Rudo Quest could not load the dashboard aggregates."
          action={
            <AppButton variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </AppButton>
          }
        />
      </main>
    );
  }

  const managedProjects =
    query.data.managedProjects ??
    query.data.projects.filter((p) => hasExecutiveAccess(projectAccessRole(p)));
  const canReport = managedProjects.length > 0;
  const switcher = canReport ? (
    <AppSwitcher
      tabGroup="dashboard"
      label="Dashboard views"
      value={management ? "report" : "personal"}
      onChange={(v) => setManagement(v === "report")}
      options={[
        {
          value: "personal",
          label: "My work",
          icon: <LayoutDashboard className="size-4 shrink-0" />,
        },
        {
          value: "report",
          label: "Management overview",
          icon: <ChartNoAxesCombined className="size-4 shrink-0" />,
        },
      ]}
      className="grid-cols-[minmax(0,0.8fr)_minmax(0,1.3fr)] sm:w-[min(26rem,58vw)] sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.25fr)]"
    />
  ) : undefined;
  if (management && canReport)
    return (
      <main className="mx-auto grid min-h-0 min-w-0 max-w-[94rem] grid-cols-1 content-start gap-5 p-4 md:p-8 lg:h-full lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden lg:py-5 xl:py-8">
        <PageHeader
          title="Dashboard"
          action={switcher}
          description="Today, weekly progress, completion rhythm, and project load."
        />
        <div
          hidden
          role="tabpanel"
          id="dashboard-panel-personal"
          aria-labelledby="dashboard-tab-personal"
        />
        <div
          role="tabpanel"
          tabIndex={0}
          id="dashboard-panel-report"
          aria-labelledby="dashboard-tab-report"
          className="grid min-h-0 min-w-0 grid-cols-1 lg:grid-rows-[minmax(0,1fr)]"
        >
          <ExecutiveDashboard projects={managedProjects} />
        </div>
      </main>
    );
  const todayTasks = [...query.data.today.overdue, ...query.data.today.tasks];

  const todayGroups = Array.from(
    todayTasks.reduce((groups, task) => {
      const key = task.project?.id ?? "personal";

      const current = groups.get(key) ?? {
        title: task.project?.title ?? "Personal",
        tasks: [] as TaskDto[],
      };

      current.tasks.push(task);

      groups.set(key, current);

      return groups;
    }, new Map<string, { title: string; tasks: TaskDto[] }>()),
  );

  const chartMax = Math.max(1, ...query.data.weeklyProgress.days.map((day) => day.total));

  return (
    <main className="mx-auto grid min-w-0 grid-cols-1 max-w-[94rem] gap-4 px-4 py-5 sm:gap-5 sm:px-5 md:gap-6 md:p-8 lg:h-full lg:min-h-0 lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-y-auto lg:gap-4 lg:py-4 lg:[@media(min-height:900px)]:gap-6 lg:[@media(min-height:900px)]:py-8">
      <PageHeader
        title="Dashboard"
        action={switcher}
        description="Today, weekly progress, completion rhythm, and project load."
      />

      {canReport && (
        <div
          hidden
          role="tabpanel"
          id="dashboard-panel-report"
          aria-labelledby="dashboard-tab-report"
        />
      )}
      <div
        role={canReport ? "tabpanel" : undefined}
        tabIndex={canReport ? 0 : undefined}
        id="dashboard-panel-personal"
        aria-labelledby={canReport ? "dashboard-tab-personal" : undefined}
        className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:gap-6 lg:min-h-0 lg:gap-4 lg:grid-rows-[minmax(12rem,1.15fr)_minmax(10rem,1fr)]"
      >
        <section className="grid min-h-0 min-w-0 items-stretch gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <AppPanel
            bodyClassName="flex flex-1 flex-col gap-0 overflow-auto pb-1"
            title="Today"
            icon={<CalendarCheck className="size-5" />}
            description="Overdue and scheduled work for the day."
            className={panelLayout}
          >
            {todayTasks.length ? (
              <BoundedCardList
                label="Today's tasks"
                className="max-h-[24rem] gap-3 lg:max-h-none"
              >
                <ProgressiveRows>
                  {todayGroups.map(([key, group]) => (
                    <section key={key} className="grid min-w-0 grid-cols-1 gap-2">
                      <div className="flex min-w-0 items-center justify-between gap-3">
                        <h3 className="min-w-0 truncate text-sm font-semibold">
                          <BidiText>{group.title}</BidiText>
                        </h3>

                        <Link
                          href={`/weekly?date=${todayDate}`}
                          className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold text-brand hover:underline"
                        >
                          Open in Weekly
                        </Link>
                      </div>

                      <div className="grid min-w-0 gap-2">
                        <ProgressiveRows>
                          {group.tasks.map((task) => (
                            <TaskRow
                              key={task.id}
                              task={task}
                              disabled={!online}
                              onOpen={(target) => setSelectedTask(target)}
                              onStart={(target) =>
                                taskMutation.mutate({
                                  task: target,
                                  action: "start",
                                })
                              }
                              onCompleteToggle={(target) =>
                                taskMutation.mutate({
                                  task: target,
                                  ...taskStep(target).mutation,
                                })
                              }
                            />
                          ))}
                        </ProgressiveRows>
                      </div>
                    </section>
                  ))}
                </ProgressiveRows>
              </BoundedCardList>
            ) : (
              <AppEmptyState
                fitHeight
                title="Clear today"
                description="No overdue or incomplete tasks scheduled for today."
              />
            )}
          </AppPanel>

          <AppPanel
            className={panelLayout}
            bodyClassName="flex flex-1 flex-col gap-0 overflow-auto pb-1"
            title="Weekly progress"
            icon={<ChartColumn className="size-5" />}
            description="Completed tasks across this week."
          >
            <div className="flex min-w-0 items-end justify-between">
              <div className="min-w-0 lg:[@media(max-height:740px)]:flex lg:[@media(max-height:740px)]:items-center lg:[@media(max-height:740px)]:gap-3">
                <p className="font-mono text-3xl font-semibold sm:text-4xl lg:[@media(max-height:740px)]:text-2xl">
                  {query.data.weeklyProgress.percent}%
                </p>

                <p className="text-sm text-text-secondary">
                  {query.data.weeklyProgress.completed} /{" "}
                  {query.data.weeklyProgress.total} completed
                </p>
              </div>
            </div>

            <div
              className="mt-5 grid h-36 min-w-0 shrink-0 grid-cols-7 items-end gap-2 overflow-hidden rounded-lg bg-surface-muted/45 px-3 pb-2 pt-4 lg:mt-2 lg:h-auto lg:max-h-36 lg:min-h-16 lg:pt-2 lg:flex-1 lg:shrink"
              role="img"
              aria-label={`Seven-day completion chart. ${query.data.weeklyProgress.completed} of ${query.data.weeklyProgress.total} tasks completed this week.`}
            >
              {query.data.weeklyProgress.days.map((day) => {
                const totalHeight = Math.max(10, (day.total / chartMax) * 100);

                const completedHeight = day.total
                  ? Math.max(8, (day.completed / day.total) * 100)
                  : 0;

                return (
                  <div
                    key={day.date}
                    className="grid h-full min-w-0 grid-rows-[1fr_auto] items-end gap-2"
                    title={`${format(
                      parseISO(day.date),
                      "EEEE",
                    )}: ${day.completed} of ${day.total} completed`}
                  >
                    <div className="flex h-full items-end justify-center">
                      <span
                        className="relative block w-full max-w-8 overflow-hidden rounded-t-md bg-quest-muted/55"
                        style={{
                          height: `${totalHeight}%`,
                        }}
                      >
                        <span
                          className="absolute inset-x-0 bottom-0 rounded-t-md bg-quest transition-[height] duration-400 ease-out"
                          style={{
                            height: `${completedHeight}%`,
                          }}
                        />
                      </span>
                    </div>

                    <span className="truncate text-center font-mono text-[10px] text-text-tertiary">
                      {format(parseISO(day.date), "EEE").slice(0, 1)}
                    </span>
                  </div>
                );
              })}

              <span className="sr-only">
                {query.data.weeklyProgress.days
                  .map(
                    (day) =>
                      `${format(
                        parseISO(day.date),
                        "EEEE",
                      )}: ${day.completed} of ${day.total} completed`,
                  )
                  .join("; ")}
              </span>
            </div>
          </AppPanel>
        </section>

        {selectedTask ? (
          <TaskDetailSheet
            task={selectedTask}
            open={Boolean(selectedTask)}
            offline={!online}
            pending={taskMutation.isPending}
            conflict={
              taskMutation.isError &&
              typeof taskMutation.error === "object" &&
              taskMutation.error !== null &&
              "status" in taskMutation.error &&
              taskMutation.error.status === 409
            }
            onOpenChange={(open) => {
              if (!open) {
                setSelectedTask(null);
              }
            }}
            onOpenRelatedTask={setSelectedTask}
            onAction={(task, action, body) =>
              taskMutation.mutate({
                task,
                body,
                action,
              })
            }
            onArchive={(task) => {
              taskMutation.mutate({
                task,
                action: "archive",
              });

              setSelectedTask(null);
            }}
            onSave={async (task, values) => {
              await taskMutation.mutateAsync({
                task,
                action: "update",
                body: values,
              });
            }}
          />
        ) : null}

        <section className="grid min-h-0 min-w-0 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <AppPanel
            className={panelLayout}
            bodyClassName="flex flex-1 flex-col gap-0 overflow-auto pb-1"
            title="Activity"
            icon={<Activity className="size-5" />}
            description={`${query.data.heatmap.streak} day current completion streak.`}
          >
            <ActivityHeatmap
              days={query.data.heatmap.days}
              endDate={todayDate}
              fitHeight
            />
          </AppPanel>

          <AppPanel
            bodyClassName="flex flex-1 flex-col gap-0 overflow-auto pb-1"
            title="Projects"
            icon={<FolderKanban className="size-5" />}
            description="Open work and weekly completion by project."
            className={panelLayout}
          >
            {query.data.projects.length ? (
              <BoundedCardList
                label="Project summaries"
                className="max-h-[24rem] lg:max-h-none"
              >
                {query.data.projects.map((project) => (
                  <ProjectCard key={project.id} project={project} compact />
                ))}
              </BoundedCardList>
            ) : (
              <AppEmptyState
                fitHeight
                title="No projects yet"
                description="Create a project when work needs collaborators."
              />
            )}
          </AppPanel>
        </section>
      </div>
    </main>
  );
}

function DashboardSkeleton() {
  return (
    <main className="grid min-w-0 gap-4 px-4 py-5 sm:px-5 md:p-8 lg:h-full lg:min-h-0 lg:grid-rows-[auto_1fr_1fr] lg:[&>*]:h-auto lg:[&>:first-child]:h-12">
      <AppSkeleton className="h-12 w-56" />
      <AppSkeleton className="h-64 w-full" />
      <AppSkeleton className="h-64 w-full" />
    </main>
  );
}
