"use client";
import { splitCompletions } from "./board-filters";
import { ChevronUp, ChevronDown } from "lucide-react";

import {
  hasExecutiveAccess,
  isProjectManager,
  projectAccessRole,
} from "@/lib/project-roles";
import { AppSwitcher } from "@/components/ui/app-switcher";
import { AppDisclosure } from "@/components/ui/app-disclosure";
import { AppIconButton } from "@/components/ui/app-icon-button";
import { OverdueIndicator } from "@/components/ui/overdue-indicator";
import { TaskSummary } from "@/components/ui/task-summary";
import {
  ActivityFilters,
  activityParams,
  emptyActivityFilters,
} from "@/components/shared/activity-filters";
import { ActivityFeedItem } from "@/components/shared/activity-feed-item";
import { BidiText } from "@/components/shared/bidi-text";
import { BoundedCardList } from "@/components/shared/bounded-card-list";
import { ProgressiveRows } from "@/components/shared/progressive-rows";
import { useHydrated } from "@/hooks/use-hydrated";
import { Columns3, Network, ChartNoAxesCombined } from "lucide-react";
import { ProjectProgress } from "./project-progress";
import { TaskDifficulty } from "@/components/ui/task-difficulty";

import { useParams } from "next/navigation";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { filterBoard, initialBoardFilters, overdue } from "./board-filters";
import { useEffect, useMemo } from "react";

import type {
  ActivityPageDto,
  ArchivedTaskFilters,
  ProfileDto,
  ProfileSummary,
  ProjectRole,
  ProjectSummary,
  TaskDto,
  TaskStatus,
} from "@/types/domain";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  CircleDotDashed,
  Clock3,
  Filter,
  Gift,
  GripVertical,
  ListTodo,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { AppEmptyState } from "@/components/ui/app-empty-state";
import { AppInput } from "@/components/ui/app-input";
import { AppPagination } from "@/components/ui/app-pagination";
import { AppSelect } from "@/components/ui/app-select";
import { AppSkeleton } from "@/components/ui/app-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { AppButton } from "@/components/ui/app-button";
import { AppDatePicker } from "@/components/ui/app-date-picker";
import { useTaskMutation } from "@/features/tasks/task-hooks";
import { getDateInTimeZone, getMondayWeekStart } from "@/lib/utils/dates";
import dynamic from "next/dynamic";

const ProjectRewards = dynamic(
  () => import("./project-rewards").then((m) => m.ProjectRewards),
  { loading: DialogLoading },
);
const ExecutiveDashboard = dynamic(
  () => import("../dashboard/executive-dashboard").then((m) => m.ExecutiveDashboard),
  { loading: () => <AppSkeleton className="h-52" /> },
);
const TaskGraph = dynamic(() => import("./task-graph").then((m) => m.TaskGraph), {
  loading: () => <AppSkeleton className="h-64" />,
});
import { DialogLoading, TaskDetailSheet } from "@/components/ui/lazy-task-sheets";
import { useOnline } from "@/hooks/use-online";
import { useState, type DragEvent } from "react";
import {
  useRestoreTask,
  useProjectArchivedTasks,
} from "@/features/tasks/task-history-hooks";
import Link from "next/link";
import { ProjectIconGlyph } from "./project-pickers";
import { getProjectColor } from "@/lib/theme/project-colors";
import { parseISO } from "date-fns";
import { MobileAddTask } from "@/components/shared/mobile-add-task";
import { AppAvatar } from "@/components/ui/app-avatar";
import { cn } from "@/lib/utils/cn";
const TaskCreateSheet = dynamic(
  () =>
    import("@/components/ui/task-create-sheet").then((module) => module.TaskCreateSheet),
  { loading: DialogLoading },
);
import { TaskClassification } from "@/components/ui/task-classification";

/**
 * Purpose: Render project detail with tasks, members, GitHub status, and activity.
 * Inputs: Project route parameter and optional server-fetched summary and board.
 * Output: Project detail UI.
 * Side effects: Fetches project, tasks, and activity data.
 */
export function ProjectDetailScreen({
  initial,
  board,
}: {
  initial?: ProjectSummary;
  board?: { weekStart: string; tasks: TaskDto[]; now: number };
} = {}) {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const project = useQuery({
    queryKey: queryKeys.project(projectId),
    initialData: initial?.id === projectId ? initial : undefined,
    queryFn: ({ signal }) => apiGet<ProjectSummary>(`/api/projects/${projectId}`, signal),
  });
  const profile = useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => apiGet<ProfileDto>("/api/me", signal),
  });
  const calendarTimeZone =
    project.data?.timeZone ??
    profile.data?.timeZone ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const snapshot = initial?.id === projectId ? board : undefined;
  const [now, setNow] = useState(() => snapshot?.now ?? Date.now());
  const currentDate = getDateInTimeZone(new Date(now), calendarTimeZone);
  const weekStart = getMondayWeekStart(parseISO(currentDate));
  const tasks = useQuery({
    queryKey: [...queryKeys.tasksWeek(weekStart), projectId],
    initialData: snapshot?.weekStart === weekStart ? snapshot.tasks : undefined,
    queryFn: ({ signal }) =>
      apiGet<TaskDto[]>(
        `/api/tasks/week?weekStart=${weekStart}&projectId=${projectId}`,
        signal,
      ),
    enabled: Boolean(projectId),
  });
  const [tab, setTab] = useState("Completed");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const members = useQuery({
    queryKey: queryKeys.projectMembers(projectId),
    queryFn: ({ signal }) =>
      apiGet<(ProfileSummary & { role: ProjectRole; joinedAt: string })[]>(
        `/api/projects/${projectId}/members`,
        signal,
      ),
    enabled:
      Boolean(projectId) && (filtersOpen || tab === "Archived" || tab === "Activity"),
  });
  const [activityFilters, setActivityFilters] = useState(emptyActivityFilters);
  const activitySearch = activityParams({ ...activityFilters, projectId });
  const activity = useInfiniteQuery({
    queryKey: ["activity", "project", projectId, activitySearch],
    queryFn: ({ pageParam, signal }) =>
      apiGet<ActivityPageDto>(
        `/api/activity?${activitySearch}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""}`,
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.cursor,
    enabled: Boolean(project.data) && tab === "Activity",
  });
  const mutation = useTaskMutation(weekStart);
  const online = useOnline();
  const [selectedTask, setSelectedTask] = useState<TaskDto | null>(null);
  const [rewardView, setRewardView] = useState<"create" | "overview" | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [archivedSearch, setArchivedSearch] = useState("");
  const [archivedFilters, setArchivedFilters] = useState<ArchivedTaskFilters>({});
  const [showArchivedFilters, setShowArchivedFilters] = useState(false);

  const archivedOpen = tab === "Archived",
    activityOpen = tab === "Activity";
  const [view, setView] = useState("Board");
  const [filters, setFilters] = useState(initialBoardFilters);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const filtered = useMemo(
    () => filterBoard(tasks.data ?? [], filters, now),
    [tasks.data, filters, now],
  );
  const archivedTasks = useProjectArchivedTasks(
    projectId,
    archivedSearch,
    archivedFilters,
    archivedOpen,
  );
  const restore = useRestoreTask({ weekStart });
  const archivedItems = useMemo(
    () => archivedTasks.data?.pages.flatMap((page) => page.items) ?? [],
    [archivedTasks.data],
  );
  const activityItems = useMemo(
    () => activity.data?.pages.flatMap((page) => page.items) ?? [],
    [activity.data],
  );
  const { board: boardTasks, history: completedTasks } = useMemo(
    () => splitCompletions(filtered),
    [filtered],
  );
  const missedTasks = useMemo(
    () => filtered.filter((t) => overdue(t, now)),
    [filtered, now],
  );

  const visibleTasks = view === "Board" ? boardTasks : filtered;
  const checklistTotal = visibleTasks.reduce((s, t) => s + t.subtaskTotal, 0);
  if (project.isLoading)
    return (
      <main className="p-5 md:p-8">
        <AppSkeleton className="h-64" />
      </main>
    );
  if (!project.data)
    return (
      <main className="p-5 md:p-8">
        <AppEmptyState
          title="Project unavailable"
          description="This project could not be loaded."
        />
      </main>
    );
  const actorRole = projectAccessRole(project.data);
  const canCreateTask = actorRole !== "VIEWER" && !project.data.archivedAt;
  const canCreateReward =
    (project.data.isAppAdmin || project.data.role === "SENIOR_MANAGER") &&
    !project.data.archivedAt;
  const projectColor = getProjectColor(project.data.colorKey);
  return (
    <main className="mx-auto grid min-w-0 grid-cols-1 w-full max-w-[100rem] gap-5 p-3 min-[365px]:p-5 md:p-8">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 sm:gap-4">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-lg sm:size-12"
          style={{ background: projectColor.soft, color: projectColor.text }}
        >
          <ProjectIconGlyph iconKey={project.data.iconKey} className="size-6" />
        </span>
        <div className="min-w-0">
          <PageHeader
            compact
            title={project.data.title}
            description={project.data.description ?? undefined}
          />
        </div>
        <div className="col-span-2 flex flex-wrap items-center justify-start gap-2 max-[365px]:gap-1 max-[365px]:[&>button]:gap-1 max-[365px]:[&>button]:px-2 max-[365px]:[&>button]:text-xs sm:col-span-1 sm:justify-end">
          {canCreateReward && (
            <AppButton
              size="sm"
              variant="secondary"
              disabled={!online}
              onClick={() => setRewardView("create")}
            >
              <Plus className="size-4" />
              Add reward
            </AppButton>
          )}
          {canCreateTask ? (
            <AppButton
              className="hidden md:inline-flex"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" aria-hidden="true" />
              Create task
            </AppButton>
          ) : null}
          {isProjectManager(actorRole) ? (
            <AppButton asChild variant="secondary" className="px-3">
              <Link
                href={`/projects/${project.data.id}/settings`}
                aria-label="Project settings"
                title="Project settings"
              >
                <Settings2 className="size-5" aria-hidden="true" />
              </Link>
            </AppButton>
          ) : null}
        </div>
      </div>
      <section className="app-card min-w-0 overflow-hidden p-3 sm:p-4">
        <ProjectProgress project={project.data} />

        {hasExecutiveAccess(actorRole) && (
          <AppDisclosure
            label={
              <>
                <ChartNoAxesCombined className="size-5 text-brand" />
                Project management report
              </>
            }
            variant="ghost"
            className="mt-3 border-t-2 border-border pt-2"
            triggerClassName="px-2 font-bold"
          >
            <ExecutiveDashboard projectId={projectId} />
          </AppDisclosure>
        )}
      </section>
      {project.data.archivedAt ? (
        <p className="rounded-lg border border-warning bg-warning-soft p-4 text-sm text-text-primary">
          This project is archived. Its tasks and history remain available in read-only
          mode.
        </p>
      ) : null}
      <section className="app-card min-w-0 overflow-hidden">
        <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
            <h2 className="text-sm font-bold min-[365px]:text-base sm:text-lg">
              Project task board
            </h2>
            <span className="text-xs text-text-secondary sm:rounded-full sm:bg-quest-soft sm:px-3 sm:py-1 sm:text-quest">
              {visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"}
              {checklistTotal > 0 && (
                <>
                  {" "}
                  · {visibleTasks.reduce((s, t) => s + t.subtaskCompleted, 0)}/
                  {checklistTotal} checklist items
                </>
              )}
            </span>
          </div>
          <AppButton
            variant="secondary"
            size="sm"
            aria-label="Task rewards · View ledger"
            aria-haspopup="dialog"
            onClick={() => setRewardView("overview")}
            className="shrink-0 gap-1.5 border-warning/60 bg-warning-soft px-2.5 text-warning hover:border-warning hover:bg-warning-soft sm:gap-2 sm:px-4 sm:text-sm"
          >
            <Gift aria-hidden className="size-5" />
            <span className="hidden sm:inline">Task rewards</span>
            <span className="sm:hidden">Rewards</span>
          </AppButton>
        </header>

        <div className="grid min-w-0 grid-cols-1 gap-2 p-3 md:p-4">
          <AppSwitcher
            label="Task views"
            value={view}
            onChange={setView}
            options={[
              { value: "Board", label: "Board", icon: <Columns3 className="size-4" /> },
              { value: "List", label: "List", icon: <ListTodo className="size-4" /> },
              { value: "Graph", label: "Graph", icon: <Network className="size-4" /> },
            ]}
          />
          <AppDisclosure
            onOpenChange={setFiltersOpen}
            label={
              <>
                <Filter className="size-4 text-brand" />
                <span>Filter and sort</span>
                {Object.keys(filters).some(
                  (key) =>
                    filters[key as keyof typeof filters] !==
                    initialBoardFilters[key as keyof typeof filters],
                ) && (
                  <span className="rounded-md bg-brand-soft px-2 py-1 text-xs text-brand">
                    {filtered.length} {filtered.length === 1 ? "result" : "results"}
                  </span>
                )}
              </>
            }
          >
            <div className="grid min-w-0 grid-cols-1 items-end gap-3 rounded-lg border-2 border-border bg-surface-muted/65 p-3 sm:grid-cols-2 xl:grid-cols-4">
              {(
                [
                  ["status", "Status", kanbanColumns.map((c) => [c.status, c.title])],
                  [
                    "assignee",
                    "Assignee",
                    [
                      ["unassigned", "Unassigned"],
                      ...(members.data ?? []).map((m) => [m.id, m.displayName]),
                    ],
                  ],
                  [
                    "creator",
                    "Creator",
                    [
                      ...new Map(
                        (tasks.data ?? []).map((t) => [
                          t.createdBy.id,
                          t.createdBy.displayName,
                        ]),
                      ).entries(),
                    ],
                  ],
                  [
                    "priority",
                    "Priority",
                    ["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"].map((k) => [k, k]),
                  ],
                  [
                    "deadline",
                    "Deadline",
                    [
                      ["late", "Overdue"],
                      ["set", "Has deadline"],
                      ["none", "No deadline"],
                    ],
                  ],
                  [
                    "completion",
                    "Completion",
                    [
                      ["completed", "Completed"],
                      ["open", "Open"],
                    ],
                  ],
                  [
                    "sort",
                    "Sort",
                    [
                      "manual",
                      "deadline",
                      "priority",
                      "title",
                      "created",
                      "assignee",
                    ].map((k) => [k, k]),
                  ],
                ] as const
              ).map(([key, label, options]) => (
                <AppSelect
                  key={key}
                  label={label}
                  value={filters[key]}
                  onValueChange={(value) => setFilters({ ...filters, [key]: value })}
                  options={[
                    ...(key === "sort" ? [] : [{ value: "", label: "All" }]),
                    ...options.map(([value, text]) => ({
                      value,
                      label:
                        key === "sort" || key === "priority"
                          ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()
                          : text,
                    })),
                  ]}
                />
              ))}
              <AppButton
                variant="secondary"
                className="w-full"
                onClick={() => setFilters(initialBoardFilters)}
              >
                <RotateCcw className="size-4" aria-hidden />
                Reset filters
              </AppButton>
            </div>
          </AppDisclosure>
        </div>
        {tasks.isLoading ? <AppSkeleton className="h-36" /> : null}
        {tasks.isError ? (
          <AppEmptyState
            title="Tasks unavailable"
            description="Project tasks could not be loaded."
            action={
              <AppButton variant="secondary" onClick={() => void tasks.refetch()}>
                Try again
              </AppButton>
            }
          />
        ) : !tasks.data ? null : tasks.data.length === 0 ? (
          <AppEmptyState
            title="No tasks in this project yet"
            description="Create your first task to get started"
            action={
              <AppButton variant="primary" onClick={() => setCreateOpen(true)}>
                Create first task
              </AppButton>
            }
          />
        ) : !filtered.length ? (
          <AppEmptyState
            title="No matching tasks"
            description="Try a different filter."
            action={
              <AppButton
                variant="secondary"
                onClick={() => setFilters(initialBoardFilters)}
              >
                Clear filters
              </AppButton>
            }
          />
        ) : view === "List" ? (
          <BoundedCardList
            label="Project task list"
            className="max-h-[36rem] px-3 pb-5 md:px-4"
          >
            <ProgressiveRows>
              {filtered.map((task) => (
                <TaskSummary key={task.id} task={task} onOpen={setSelectedTask} />
              ))}
            </ProgressiveRows>
          </BoundedCardList>
        ) : view === "Graph" ? (
          <TaskGraph tasks={filtered} onOpen={setSelectedTask} />
        ) : boardTasks.length === 0 ? (
          <AppEmptyState
            title="No active project tasks"
            description="Completed tasks are available in the completed section below."
          />
        ) : (
          <ProjectKanban
            tasks={boardTasks}
            manual={filters.sort === "manual"}
            now={now}
            disabled={!online || Boolean(project.data.archivedAt)}
            pending={mutation.isPending}
            onOpen={setSelectedTask}
            onMove={(task, status, beforeId) =>
              mutation.mutate({ task, action: "move", body: { status, beforeId } })
            }
          />
        )}
      </section>

      <AppSwitcher
        label="Project task history"
        value={tab}
        onChange={setTab}
        className="grid-flow-row grid-cols-2 sm:grid-cols-4"
        options={[
          { value: "Missed", label: "Missed tasks · " + missedTasks.length },
          { value: "Completed", label: "Completed tasks · " + completedTasks.length },
          { value: "Activity", label: "Activity" },
          { value: "Archived", label: "Archived" },
        ]}
      />
      {tab === "Missed" && (
        <ProjectTaskCollection
          tasks={missedTasks}
          kind="missed"
          onOpen={setSelectedTask}
        />
      )}
      {tab === "Completed" && (
        <ProjectTaskCollection
          tasks={completedTasks}
          kind="completed"
          onOpen={setSelectedTask}
        />
      )}
      {activityOpen && (
        <section aria-label="Project activity">
          <AppDisclosure label="Filter activity" className="mb-3">
            <ActivityFilters
              members={(members.data ?? []).map((m) => ({
                value: m.id,
                label: m.displayName,
              }))}
              value={activityFilters}
              onChange={setActivityFilters}
            />
          </AppDisclosure>
          {activity.isLoading ? <AppSkeleton className="h-28" /> : null}
          {activity.isError ? (
            <AppEmptyState
              title="Activity unavailable"
              description="Project history could not be loaded."
            />
          ) : null}

          <BoundedCardList label="Project activity history" className="max-h-[30rem]">
            {activityItems.map((event) => (
              <ActivityFeedItem
                key={event.id}
                event={event}
                timeZone={calendarTimeZone}
              />
            ))}
            <AppPagination
              hasNext={Boolean(activity.hasNextPage)}
              pending={activity.isFetchingNextPage}
              label="Load older activity"
              pendingLabel="Loading older activity…"
              onNext={() => void activity.fetchNextPage()}
            />
            {!activity.isLoading && !activity.isError && !activityItems.length ? (
              <AppEmptyState
                title="No project activity"
                description="Task and membership changes will appear here."
              />
            ) : null}
          </BoundedCardList>
        </section>
      )}
      {archivedOpen && (
        <ArchivedTasksSection
          members={members.data ?? []}
          archivedSearch={archivedSearch}
          setArchivedSearch={setArchivedSearch}
          archivedFilters={archivedFilters}
          setArchivedFilters={setArchivedFilters}
          showArchivedFilters={showArchivedFilters}
          setShowArchivedFilters={setShowArchivedFilters}
          archivedItems={archivedItems}
          archivedIsLoading={archivedTasks.isLoading}
          archivedIsError={archivedTasks.isError}
          archivedHasNextPage={archivedTasks.hasNextPage}
          archivedIsFetchingNextPage={archivedTasks.isFetchingNextPage}
          archivedFetchNextPage={archivedTasks.fetchNextPage}
          archivedRefetch={archivedTasks.refetch}
          restore={restore}
          online={online}
          setSelectedTask={setSelectedTask}
        />
      )}
      {rewardView && (
        <ProjectRewards
          view={rewardView}
          onClose={() => setRewardView(null)}
          onCreate={canCreateReward ? () => setRewardView("create") : undefined}
          projectId={projectId}
          tasks={tasks.data ?? []}
          canManage={isProjectManager(actorRole)}
          disabled={!online || Boolean(project.data.archivedAt)}
        />
      )}
      {selectedTask ? (
        <TaskDetailSheet
          task={selectedTask}
          open={Boolean(selectedTask)}
          offline={!online}
          pending={mutation.isPending}
          conflict={
            mutation.isError &&
            typeof mutation.error === "object" &&
            mutation.error !== null &&
            "status" in mutation.error &&
            mutation.error.status === 409
          }
          onOpenChange={(open) => !open && setSelectedTask(null)}
          onOpenRelatedTask={setSelectedTask}
          onAction={(task, action, body) => mutation.mutate({ task, action, body })}
          onArchive={(task) => {
            mutation.mutate({ task, action: "archive" });
            setSelectedTask(null);
          }}
          onSave={async (task, values) => {
            await mutation.mutateAsync({ task, action: "update", body: values });
          }}
        />
      ) : null}
      {canCreateTask && <MobileAddTask onAdd={() => setCreateOpen(true)} />}
      {createOpen && canCreateTask ? (
        <TaskCreateSheet
          open
          project={{
            id: project.data.id,
            title: project.data.title,
            timeZone: calendarTimeZone,
          }}
          scheduledDate={currentDate}
          offline={!online}
          onOpenChange={setCreateOpen}
        />
      ) : null}
    </main>
  );
}

function ProjectTaskCollection({
  tasks,
  kind,
  onOpen,
}: {
  tasks: TaskDto[];
  kind: "missed" | "completed";
  onOpen: (task: TaskDto) => void;
}) {
  if (!tasks.length) {
    return (
      <AppEmptyState
        title={kind === "completed" ? "No completed tasks" : "No missed tasks"}
        description={
          kind === "completed"
            ? "Completed project tasks will appear here."
            : "Tasks past their deadline will appear here."
        }
      />
    );
  }
  return (
    <BoundedCardList
      label={kind === "completed" ? "Completed project tasks" : "Missed project tasks"}
      className="max-h-[32rem]"
    >
      <ProgressiveRows>
        {tasks.map((task) => (
          <TaskSummary task={task} key={task.id} kind={kind} onOpen={onOpen} />
        ))}
      </ProgressiveRows>
    </BoundedCardList>
  );
}
const kanbanColumns: {
  status: TaskStatus;
  title: string;
  description: string;
  icon: typeof Circle;
}[] = [
  {
    status: "TODO",
    title: "To do",
    description: "Ready to be picked up",
    icon: Circle,
  },
  {
    status: "IN_PROGRESS",
    title: "In progress",
    description: "Actively moving",
    icon: Play,
  },
  {
    status: "PENDING_REVIEW",
    title: "Pending review",
    description: "Awaiting confirmation",
    icon: AlertCircle,
  },
  {
    status: "COMPLETE",
    title: "Complete",
    description: "Awaiting final approval",
    icon: CheckCircle2,
  },
];

function ProjectKanban({
  tasks,
  manual,
  now,
  disabled,
  pending,
  onOpen,
  onMove,
}: {
  tasks: TaskDto[];
  disabled: boolean;
  pending: boolean;
  manual: boolean;
  now: number;
  onOpen: (task: TaskDto) => void;
  onMove: (task: TaskDto, status: TaskStatus, beforeId?: string | null) => void;
}) {
  const columns = useMemo(() => {
    const groups = new Map<TaskStatus, TaskDto[]>();
    for (const task of tasks) {
      const group = groups.get(task.status);
      if (group) group.push(task);
      else groups.set(task.status, [task]);
    }
    return kanbanColumns.map((column) => ({
      ...column,
      tasks: groups.get(column.status) ?? [],
    }));
  }, [tasks]);
  const [mobileColumn, setMobileColumn] = useState<TaskStatus>(
    () => columns.find((column) => column.tasks.length)?.status ?? "TODO",
  );
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<TaskStatus | null>(null);

  const dropTask = (
    event: DragEvent<HTMLElement>,
    status: TaskStatus,
    beforeId?: string | null,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const id = event.dataTransfer.getData("text/rudo-task") || draggedId;
    const task = tasks.find((candidate) => candidate.id === id);
    setDraggedId(null);
    setOverStatus(null);
    if (
      task &&
      task.id !== beforeId &&
      (task.status !== status || manual) &&
      task.permissions.canTransition &&
      canMoveTo(task, status)
    ) {
      onMove(task, status, manual && status !== "DONE" ? (beforeId ?? null) : undefined);
    }
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 border-t-2 border-border bg-surface-muted/70 p-3 pb-5 lg:grid-cols-4">
      <AppSelect
        className="lg:hidden"
        label="Board column"
        value={mobileColumn}
        onValueChange={(value) => setMobileColumn(value as TaskStatus)}
        options={columns.map((c) => ({
          value: c.status,
          label: c.title + " · " + c.tasks.length,
        }))}
      />
      {columns.map((column) => {
        const columnTasks = column.tasks;
        const Icon = column.icon;
        const activeDrop = overStatus === column.status && draggedId;
        return (
          <section
            key={column.status}
            className={cn(
              column.status !== mobileColumn && "hidden lg:block",
              "min-w-0 lg:min-h-64 rounded-lg border-2 bg-surface/65 p-2 xl:p-3 transition-[border-color,background-color,box-shadow] duration-150",

              activeDrop
                ? "border-quest bg-quest-soft/45 shadow-[0_0_0_3px_var(--quest-soft)]"
                : "border-border",
            )}
            onDragOver={(event) => {
              if (disabled || pending) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setOverStatus(column.status);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                setOverStatus(null);
              }
            }}
            onDrop={(event) => dropTask(event, column.status)}
          >
            <header className="mb-3 flex items-start justify-between gap-1.5">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex size-7 items-center justify-center rounded-md bg-quest-soft text-quest">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold">{column.title}</h3>
                  {column.status === "COMPLETE" && (
                    <p className="text-[11px] text-text-tertiary">{column.description}</p>
                  )}
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-muted px-2 py-0.5 font-mono text-xs text-text-secondary">
                {columnTasks.length}
              </span>
            </header>
            <div className="grid min-w-0 max-h-[min(70dvh,52rem)] overflow-y-auto grid-cols-1 content-start gap-3 p-1 pb-2">
              <ProgressiveRows initialCount={4}>
                {columnTasks.map((task, index) => (
                  <div
                    key={task.id}
                    onDrop={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const after = e.clientY > rect.top + rect.height / 2;
                      const next = columnTasks[index + 1];
                      dropTask(e, column.status, after ? (next?.id ?? null) : task.id);
                    }}
                  >
                    <KanbanTaskCard
                      late={overdue(task, now)}
                      task={task}
                      disabled={disabled || pending}
                      dragging={draggedId === task.id}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/rudo-task", task.id);
                        setDraggedId(task.id);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setOverStatus(null);
                      }}
                      onOpen={() => onOpen(task)}
                      onMove={(status) => onMove(task, status)}
                    />
                    {manual &&
                      task.status !== "DONE" &&
                      task.permissions.canTransition &&
                      columnTasks.length > 1 && (
                        <div className="mt-1 flex justify-end gap-1 text-xs">
                          <AppButton
                            variant="ghost"
                            size="sm"
                            aria-label="Move up"
                            title="Move up"
                            className="size-9 min-h-9 p-0"
                            disabled={disabled || pending || task === columnTasks[0]}
                            onClick={() =>
                              onMove(task, column.status, columnTasks[index - 1]?.id)
                            }
                          >
                            <ChevronUp className="size-4" aria-hidden />
                          </AppButton>
                          <AppButton
                            variant="ghost"
                            size="sm"
                            aria-label="Move down"
                            title="Move down"
                            className="size-9 min-h-9 p-0"
                            disabled={disabled || pending || task === columnTasks.at(-1)}
                            onClick={() =>
                              onMove(
                                task,
                                column.status,
                                columnTasks[index + 2]?.id ?? null,
                              )
                            }
                          >
                            <ChevronDown className="size-4" aria-hidden />
                          </AppButton>
                        </div>
                      )}
                  </div>
                ))}
              </ProgressiveRows>
              {!columnTasks.length ? (
                <div
                  className={cn(
                    "grid min-h-28 place-items-center rounded-md border border-dashed border-border p-4 text-center text-xs text-text-tertiary",
                  )}
                >
                  <span>
                    <CircleDotDashed className="mx-auto mb-2 size-5" aria-hidden="true" />
                    Drop tasks here
                  </span>
                </div>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function canMoveTo(task: TaskDto, status: TaskStatus) {
  if (!task.permissions.canTransition || status === "DONE") return false;
  if (status === "COMPLETE")
    return (
      (task.status === "PENDING_REVIEW" || task.status === "COMPLETE") &&
      Boolean(task.permissions.canApprove)
    );
  return true;
}

let shortDate: Intl.DateTimeFormat | undefined;

function ScheduledDay({ date }: { date: string }) {
  const hydrated = useHydrated();
  if (!hydrated) return date.slice(5);
  shortDate ??= new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return shortDate.format(new Date(date));
}

function KanbanTaskCard({
  task,
  late,
  disabled,
  dragging,
  onDragStart,
  onDragEnd,
  onOpen,
  onMove,
}: {
  task: TaskDto;
  disabled: boolean;
  dragging: boolean;
  late: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onOpen: () => void;
  onMove: (status: TaskStatus) => void;
}) {
  const canMove = !disabled && task.permissions.canTransition;
  return (
    <article
      data-overdue={late || undefined}
      data-reward={task.rewardId ? "true" : undefined}
      draggable={canMove}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "group neo-tile min-w-0 bg-surface-elevated p-3 transition-[border-color,box-shadow,transform,opacity] duration-150 hover:-translate-y-0.5 hover:border-quest-muted hover:shadow-[var(--shadow-raised)]",
        late && "border-error bg-error-soft",
        dragging ? "scale-[0.98] opacity-45" : null,
      )}
    >
      <div className="relative flex items-start gap-2">
        <GripVertical
          className="mt-0.5 hidden size-4 shrink-0 text-text-tertiary 2xl:block sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          aria-hidden="true"
        />
        <AppButton
          variant="plain"
          onClick={onOpen}
          className="min-h-11 min-w-0 flex-1 text-left"
        >
          <span className="flex items-start gap-2 text-sm font-semibold">
            {task.iconKey ? (
              <ProjectIconGlyph
                iconKey={task.iconKey}
                className="mt-0.5 size-4 shrink-0 text-quest"
              />
            ) : null}
            <BidiText className="line-clamp-2 min-w-0 flex-1 text-start [overflow-wrap:anywhere]">
              {task.title}
            </BidiText>
          </span>
          {task.description ? (
            <BidiText className="mt-1 line-clamp-2 whitespace-pre-line text-start text-xs leading-5 text-text-secondary">
              {task.description}
            </BidiText>
          ) : null}
          <span
            className={cn(
              "board-metadata mt-2 flex min-w-0 items-center gap-1.5 [container-type:inline-size]",
              late && "pe-8",
            )}
          >
            <TaskClassification
              compact
              taskType={task.taskType}
              priority={task.priority}
            />
            <TaskDifficulty value={task.difficulty} />
            <time
              dateTime={task.scheduledDate}
              className="ms-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-text-secondary"
            >
              <Calendar className="size-3 shrink-0" />
              <ScheduledDay date={task.scheduledDate} />
            </time>
          </span>
        </AppButton>
        {late && task.deadlineAt && (
          <OverdueIndicator
            deadline={task.deadlineAt}
            className="absolute -end-1.5 -bottom-1"
          />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary empty:hidden">
        {task.rewardId && <span className="text-xs text-brand">Reward</span>}
        {task.subtaskTotal > 0 ? (
          <span>
            {task.subtaskCompleted}/{task.subtaskTotal} subtasks
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 border-t border-border/60 pt-1">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          {task.assignee ? (
            <>
              <AppAvatar
                name={task.assignee.displayName}
                src={task.assignee.avatarUrl}
                className="size-6"
              />
              <span className="max-w-28 truncate text-[11px] text-text-secondary">
                {task.assignee.displayName}
                {(task.assignees?.length ?? 0) > 1 && " +" + (task.assignees!.length - 1)}
              </span>
            </>
          ) : (
            <span className="text-[11px] text-text-tertiary">Unassigned</span>
          )}
          {task.scheduledTime ? (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-text-tertiary">
              <Clock3 className="size-3" aria-hidden="true" />
              {task.scheduledTime.slice(0, 5)}
            </span>
          ) : null}
        </div>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label={`Move ${task.title}`}
        >
          {kanbanColumns
            .filter(
              (column) => column.status !== task.status && canMoveTo(task, column.status),
            )
            .map((column) => (
              <AppIconButton
                key={column.status}
                type="button"
                title={`Move to ${column.title}`}
                label={`Move ${task.title} to ${column.title}`}
                className="inline-flex size-10 min-h-10 min-w-10 items-center justify-center rounded-md border-0 bg-transparent shadow-none text-text-secondary transition-colors hover:bg-quest-soft hover:text-quest disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quest"
                disabled={!canMove}
                onClick={() => onMove(column.status)}
              >
                <column.icon className="size-4" aria-hidden="true" />
              </AppIconButton>
            ))}
        </div>
      </div>
      {task.status === "COMPLETE" && task.permissions.canApprove && (
        <AppButton
          type="button"
          className="mt-2 w-full"
          disabled={!canMove}
          onClick={() => onMove("DONE")}
        >
          <CheckCircle2 className="size-4" aria-hidden="true" /> Mark done
        </AppButton>
      )}
    </article>
  );
}

/**
 * Purpose: Render the Archived Tasks section for a project.
 * Inputs: Project data, members, search/filters state, archived tasks data, and callbacks.
 * Output: Searchable, filterable list of archived tasks with restore capability.
 * Side effects: Fetches archived tasks, handles restore mutations.
 */
function ArchivedTasksSection({
  members,
  archivedSearch,
  setArchivedSearch,
  archivedFilters,
  setArchivedFilters,
  showArchivedFilters,
  setShowArchivedFilters,
  archivedItems,
  archivedIsLoading,
  archivedIsError,
  archivedHasNextPage,
  archivedIsFetchingNextPage,
  archivedFetchNextPage,
  archivedRefetch,
  restore,
  online,
  setSelectedTask,
}: {
  members: (ProfileSummary & { role: ProjectRole; joinedAt: string })[];
  archivedSearch: string;
  setArchivedSearch: (value: string) => void;
  archivedFilters: ArchivedTaskFilters;
  setArchivedFilters: (
    value: ArchivedTaskFilters | ((prev: ArchivedTaskFilters) => ArchivedTaskFilters),
  ) => void;
  showArchivedFilters: boolean;
  setShowArchivedFilters: (value: boolean) => void;
  archivedItems: TaskDto[];
  archivedIsLoading: boolean;
  archivedIsError: boolean;
  archivedHasNextPage: boolean;
  archivedIsFetchingNextPage: boolean;
  archivedFetchNextPage: () => void;
  archivedRefetch: () => void;
  restore: ReturnType<typeof useRestoreTask>;
  online: boolean;
  setSelectedTask: (task: TaskDto | null) => void;
}) {
  const hasActiveFilters = Boolean(
    archivedFilters.priority ||
    archivedFilters.assigneeId ||
    archivedFilters.completedFrom ||
    archivedFilters.completedTo ||
    archivedFilters.archivedFrom ||
    archivedFilters.archivedTo ||
    archivedFilters.status,
  );

  const handleFilterChange = (
    key: keyof ArchivedTaskFilters,
    value: string | undefined,
  ) => {
    setArchivedFilters((prev: ArchivedTaskFilters) => {
      const next: ArchivedTaskFilters = { ...prev };
      if (value) {
        next[key] = value;
      } else {
        delete next[key];
      }
      return next;
    });
  };

  const clearFilters = () => {
    setArchivedFilters({});
  };

  const memberOptions = members.map((m) => ({
    value: m.id,
    label: m.displayName,
  }));

  const priorityOptions = [
    { value: "NONE", label: "None" },
    { value: "LOW", label: "Low" },
    { value: "MEDIUM", label: "Medium" },
    { value: "HIGH", label: "High" },
    { value: "URGENT", label: "Urgent" },
  ];

  const statusOptions = [
    { value: "TODO", label: "To Do" },
    { value: "IN_PROGRESS", label: "In Progress" },
    { value: "PENDING_REVIEW", label: "Pending for Review" },
    { value: "COMPLETE", label: "Complete" },
    { value: "DONE", label: "Done" },
  ];

  const openArchivedTask = (task: TaskDto) => {
    setSelectedTask(task);
  };

  const handleRestore = (task: TaskDto) => {
    restore.mutate(task);
  };

  return (
    <div className="space-y-4">
      {/* Search and Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-tertiary"
            aria-hidden="true"
          />
          <AppInput
            placeholder="Search by title or description..."
            value={archivedSearch}
            onChange={(e) => setArchivedSearch(e.currentTarget.value)}
            className="pl-9"
            disabled={archivedIsLoading}
          />
        </div>
        <AppButton
          variant={showArchivedFilters ? "secondary" : "ghost"}
          onClick={() => setShowArchivedFilters(!showArchivedFilters)}
          className="gap-2"
        >
          <Filter className="size-4" aria-hidden="true" />
          Filters
          {hasActiveFilters && (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand text-white text-[10px] font-medium">
              {Object.values(archivedFilters).filter(Boolean).length}
            </span>
          )}
        </AppButton>
        {archivedIsError && (
          <AppButton variant="secondary" size="sm" onClick={() => archivedRefetch()}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Retry
          </AppButton>
        )}
      </div>

      {/* Advanced Filters Panel */}
      {showArchivedFilters && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 p-3 rounded-lg border border-border bg-surface-muted/50">
          <AppSelect
            label="Priority"
            value={archivedFilters.priority ?? ""}
            onValueChange={(v) => handleFilterChange("priority", v)}
            options={[{ value: "", label: "All priorities" }, ...priorityOptions]}
            placeholder="All priorities"
          />
          <AppSelect
            label="Assignee"
            value={archivedFilters.assigneeId ?? ""}
            onValueChange={(v) => handleFilterChange("assigneeId", v)}
            options={[{ value: "", label: "All assignees" }, ...memberOptions]}
            placeholder="All assignees"
          />
          <AppSelect
            label="Status"
            value={archivedFilters.status ?? ""}
            onValueChange={(v) => handleFilterChange("status", v)}
            options={[{ value: "", label: "All statuses" }, ...statusOptions]}
            placeholder="All statuses"
          />
          <div className="flex items-center gap-2">
            <AppButton variant="ghost" size="sm" onClick={clearFilters} className="h-10">
              <X className="size-3.5 mr-1" aria-hidden="true" />
              Clear all
            </AppButton>
          </div>
          <div className="grid gap-1">
            <AppDatePicker
              label="Completed from"
              value={archivedFilters.completedFrom ?? ""}
              onValueChange={(value) => handleFilterChange("completedFrom", value)}
              placeholder="YYYY-MM-DD"
              className="h-10"
            />
          </div>
          <div className="grid gap-1">
            <AppDatePicker
              label="Completed to"
              value={archivedFilters.completedTo ?? ""}
              onValueChange={(value) => handleFilterChange("completedTo", value)}
              placeholder="YYYY-MM-DD"
              className="h-10"
            />
          </div>
          <div className="grid gap-1">
            <AppDatePicker
              label="Archived from"
              value={archivedFilters.archivedFrom ?? ""}
              onValueChange={(value) => handleFilterChange("archivedFrom", value)}
              placeholder="YYYY-MM-DD"
              className="h-10"
            />
          </div>
          <div className="grid gap-1">
            <AppDatePicker
              label="Archived to"
              value={archivedFilters.archivedTo ?? ""}
              onValueChange={(value) => handleFilterChange("archivedTo", value)}
              placeholder="YYYY-MM-DD"
              className="h-10"
            />
          </div>
        </div>
      )}

      {/* Archived Tasks List */}
      <div className="grid gap-2 max-h-[28rem] overflow-y-auto pr-2 [scrollbar-gutter:stable]">
        {archivedIsLoading ? (
          <AppSkeleton className="h-64" />
        ) : archivedIsError ? (
          <AppEmptyState
            title="Archived tasks unavailable"
            description="The archived tasks list could not be loaded."
            action={
              <AppButton variant="secondary" onClick={() => archivedRefetch()}>
                Try again
              </AppButton>
            }
          />
        ) : !archivedItems.length ? (
          <AppEmptyState
            title="No archived tasks"
            description={
              archivedSearch || hasActiveFilters
                ? "No archived tasks match your search or filters."
                : "Archived tasks will appear here when tasks are archived."
            }
          />
        ) : (
          <>
            {archivedItems.map((task) => (
              <ArchivedTaskRow
                key={task.id}
                task={task}
                online={online}
                restoring={restore.isPending}
                onOpen={openArchivedTask}
                onRestore={handleRestore}
              />
            ))}
            <AppPagination
              hasNext={Boolean(archivedHasNextPage)}
              pending={archivedIsFetchingNextPage}
              label="Load older archived tasks"
              pendingLabel="Loading older tasks…"
              onNext={() => void archivedFetchNextPage()}
            />
          </>
        )}
      </div>
    </div>
  );
}

function ArchivedTaskRow({
  task,
  online,
  restoring,
  onOpen,
  onRestore,
}: {
  task: TaskDto;
  online: boolean;
  restoring: boolean;
  onOpen: (task: TaskDto) => void;
  onRestore: (task: TaskDto) => void;
}) {
  return (
    <article className="grid min-w-0 grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <TaskSummary task={task} onOpen={onOpen} kind="archived" />
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        <AppButton
          size="sm"
          disabled={!online || restoring || !task.permissions.canArchive}
          onClick={() => onRestore(task)}
          aria-label={`Restore ${task.title}`}
        >
          <RotateCcw className="size-4" aria-hidden="true" /> Restore
        </AppButton>
      </div>
    </article>
  );
}
