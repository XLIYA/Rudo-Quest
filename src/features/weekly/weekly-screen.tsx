"use client";
import { taskStep } from "@/lib/task-workflow";

import { addDays, format, isValid, parseISO } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { AppToast } from "@/components/ui/app-toast";
import { AppButton } from "@/components/ui/app-button";
import { AppEmptyState } from "@/components/ui/app-empty-state";
import { AppIconButton } from "@/components/ui/app-icon-button";
import { AppInput } from "@/components/ui/app-input";
import { AppSkeleton } from "@/components/ui/app-skeleton";

import { TaskDetailSheet } from "@/components/ui/lazy-task-sheets";
import { TaskDifficultyPicker } from "@/components/ui/task-difficulty";
import { TaskRow } from "@/components/ui/task-row";
import { MobileAddTask } from "@/components/shared/mobile-add-task";
import { PageHeader } from "@/components/shared/page-header";
import { useOnline } from "@/hooks/use-online";
import { getDateInTimeZone, getMondayWeekStart, getWeekDates } from "@/lib/utils/dates";
import type { ProfileDto, TaskDto } from "@/types/domain";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import {
  useCreateTask,
  useTaskMutation,
  useWeekTasks,
} from "@/features/tasks/task-hooks";
import { WeeklyProgress } from "@/features/weekly/weekly-progress";

/**
 * Purpose: Render the central Monday-Sunday accordion planner.
 * Inputs: URL search params for week/date state.
 * Output: Weekly task planning UI.
 * Side effects: Fetches and mutates tasks through Query hooks.
 */
export function WeeklyScreen() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const profile = useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => apiGet<ProfileDto>("/api/me", signal),
  });
  const timeZone =
    profile.data?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = getDateInTimeZone(new Date(), timeZone);
  const requestedDateValue = searchParams.get("date");
  const requestedDate =
    requestedDateValue === "closed" ||
    (requestedDateValue &&
      /^\d{4}-\d{2}-\d{2}$/.test(requestedDateValue) &&
      isValid(parseISO(requestedDateValue)))
      ? requestedDateValue
      : null;
  const requestedWeekStart = validDate(searchParams.get("weekStart"));
  const weekStart = requestedWeekStart
    ? getMondayWeekStart(parseISO(requestedWeekStart))
    : requestedDate && requestedDate !== "closed"
      ? getMondayWeekStart(parseISO(requestedDate))
      : getMondayWeekStart(parseISO(today));
  const dates = getWeekDates(weekStart);
  const selectedDate =
    requestedDate === "closed"
      ? "closed"
      : requestedDate && dates.includes(requestedDate)
        ? requestedDate
        : dates.includes(today)
          ? today
          : weekStart;
  const [quickDifficulty, setQuickDifficulty] = useState(1);
  const [quickTitle, setQuickTitle] = useState("");
  const [manualQuickDate, setManualQuickDate] = useState<string | null>(null);
  // The quick-add FAB links to /weekly?quickAdd=1. Derive that open state from
  // the URL on every render so an already-mounted screen still reacts to the
  // navigation; the manual per-day "Add a task..." buttons keep local state.
  const urlQuickDate =
    searchParams.get("quickAdd") && selectedDate !== "closed" ? selectedDate : null;
  const quickDate = manualQuickDate === selectedDate ? manualQuickDate : urlQuickDate;
  const addDate =
    selectedDate === "closed"
      ? dates.includes(today)
        ? today
        : weekStart
      : selectedDate;
  const online = useOnline();
  const query = useWeekTasks(weekStart);
  const createTask = useCreateTask(weekStart);
  const mutateTask = useTaskMutation(weekStart);
  const expandedDate = dates.includes(selectedDate) ? selectedDate : "";
  const linkedTaskId = searchParams.get("task");
  const weekTask = query.data?.find((task) => task.id === linkedTaskId) ?? null;
  // Task links (notifications, push taps, project activity) point here for all
  // tasks, but the week query only lists personal tasks plus the selected
  // week's rows. Fetch a linked task that is not in the week list directly by
  // id so every /weekly?date=…&task=… entry point opens the task detail sheet.
  const linkedTaskQuery = useQuery({
    queryKey: queryKeys.task(linkedTaskId ?? ""),
    queryFn: ({ signal }) => apiGet<TaskDto>(`/api/tasks/${linkedTaskId}`, signal),
    enabled: Boolean(linkedTaskId) && !weekTask,
  });
  const linkedTask = weekTask ?? linkedTaskQuery.data ?? null;

  /**
   * Purpose: Open a task detail deep link without losing week/day URL state.
   * Inputs: Selected task.
   * Output: Void.
   * Side effects: Replaces the current route query.
   */
  const openTask = (task: TaskDto) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set("task", task.id);
    window.history.replaceState(null, "", `/weekly?${next.toString()}`);
  };

  /**
   * Purpose: Close task detail while preserving the current planner location.
   * Inputs: None.
   * Output: Void.
   * Side effects: Removes the task query parameter.
   */
  const closeTask = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("task");
    const queryString = next.toString();
    window.history.replaceState(
      null,
      "",
      queryString ? `/weekly?${queryString}` : "/weekly",
    );
  };

  /**
   * Purpose: Close quick-add and clear its URL flag so the next FAB press can
   * re-trigger the effect above.
   * Inputs: None.
   * Output: Void.
   * Side effects: Removes the quickAdd query parameter and resets local state.
   */
  const closeQuickAdd = () => {
    setQuickTitle("");
    setQuickDifficulty(1);
    setManualQuickDate(null);
    const next = new URLSearchParams(searchParams.toString());
    if (!next.has("quickAdd")) return;
    next.delete("quickAdd");
    const queryString = next.toString();
    window.history.replaceState(
      null,
      "",
      queryString ? `/weekly?${queryString}` : "/weekly",
    );
  };

  /**
   * Purpose: Navigate exactly one Monday-Sunday interval.
   * Inputs: Previous or next direction.
   * Output: Void.
   * Side effects: Pushes restorable week/day URL state.
   */
  const navigateWeek = (direction: -1 | 1) => {
    const next = format(addDays(parseISO(weekStart), direction * 7), "yyyy-MM-dd");
    router.push(`/weekly?weekStart=${next}&date=${next}`);
  };

  /**
   * Purpose: Create a personal task for the expanded day from the inline input.
   * Inputs: Target ISO date.
   * Output: Promise resolving after optimistic creation settles.
   * Side effects: Starts a mutation and clears quick-add state on success.
   * Failure behavior: Blocks offline and retains input after API failure.
   */
  const submitQuick = async (date: string) => {
    if (!online) return AppToast("Offline. Task creation is disabled.", "error");
    if (!quickTitle.trim()) return;
    try {
      await createTask.mutateAsync({
        title: quickTitle.trim(),
        difficulty: quickDifficulty,
        scheduledDate: date,
        scheduledTimeZone: timeZone,
      });
    } catch {
      return;
    }
    closeQuickAdd();
  };

  return (
    <main className="mx-auto grid max-w-5xl gap-5 p-3 min-[365px]:p-5 md:p-8">
      <PageHeader
        title="Weekly"
        inlineAction
        description={`${format(parseISO(weekStart), "MMM d")} - ${format(addDays(parseISO(weekStart), 6), "MMM d, yyyy")}`}
        action={
          <div className="flex items-center gap-1 min-[365px]:gap-2">
            <AppIconButton label="Previous week" onClick={() => navigateWeek(-1)}>
              <ChevronLeft className="size-5" />
            </AppIconButton>
            <AppButton
              variant="secondary"
              className="px-2 min-[365px]:px-4"
              onClick={() =>
                router.push(
                  `/weekly?weekStart=${getMondayWeekStart(parseISO(today))}&date=${today}`,
                )
              }
            >
              Today
            </AppButton>
            <AppIconButton label="Next week" onClick={() => navigateWeek(1)}>
              <ChevronRight className="size-5" />
            </AppIconButton>
          </div>
        }
      />
      {query.isLoading ? <AppSkeleton className="h-96 w-full" /> : null}
      {query.isError ? (
        <AppEmptyState
          title="Week unavailable"
          description="The task list could not be loaded. Check the connection and try again."
          action={
            <AppButton variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </AppButton>
          }
        />
      ) : null}
      {!query.isError && query.data ? (
        <section className="grid gap-3">
          {dates.map((date) => {
            const tasks = query.data.filter(
              (task) => task.scheduledDate === date && !task.archivedAt,
            );
            const done = tasks.filter((task) => task.status === "DONE").length;
            const open = expandedDate === date;
            const currentDay = date === today;
            const ordered = [...tasks].sort(
              (a, b) => Number(a.status === "DONE") - Number(b.status === "DONE"),
            );
            return (
              <article
                key={date}
                className={`overflow-hidden rounded-xl border bg-surface shadow-[var(--shadow-surface)] transition-[border-color,box-shadow,transform] duration-250 ${currentDay ? "border-quest-muted shadow-[0_10px_30px_color-mix(in_srgb,var(--quest)_10%,transparent)]" : "border-border hover:-translate-y-0.5 hover:border-border-strong"}`}
              >
                <AppButton
                  variant="plain"
                  type="button"
                  aria-expanded={open}
                  onClick={() => {
                    const nextDate = open ? "closed" : date;
                    // Replace instead of push so expanding and collapsing a
                    // day does not flood browser history.
                    router.replace(`/weekly?weekStart=${weekStart}&date=${nextDate}`, {
                      scroll: false,
                    });
                  }}
                  className="grid min-h-20 w-full grid-cols-[1fr_auto] items-center gap-3 rounded-xl p-4 text-left transition-colors duration-150 hover:bg-surface-muted/55"
                >
                  <span>
                    <span className="font-display text-2xl font-semibold leading-none">
                      {format(parseISO(date), "EEEE")}
                    </span>
                    <span className="mt-1 block font-mono text-xs text-text-secondary">
                      {format(parseISO(date), "MMMM d, yyyy")} - {done} / {tasks.length}{" "}
                      completed
                      {currentDay ? " · Today" : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <WeeklyProgress completed={done} total={tasks.length} />
                    <ChevronDown
                      className={`size-5 text-text-secondary transition-transform duration-250 ease-out ${open ? "rotate-180 text-quest" : ""}`}
                      aria-hidden="true"
                    />
                  </span>
                </AppButton>
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                  aria-hidden={!open}
                  inert={!open}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="grid gap-2 border-t border-border bg-surface-muted/25 p-3">
                      {ordered.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          disabled={!online}
                          onOpen={openTask}
                          onStart={(target) =>
                            mutateTask.mutate({ task: target, action: "start" })
                          }
                          onCompleteToggle={(target) =>
                            mutateTask.mutate({
                              task: target,
                              ...taskStep(target).mutation,
                            })
                          }
                        />
                      ))}
                      {quickDate === date ? (
                        <div className="grid gap-3 rounded-lg border border-border p-3">
                          <AppInput
                            autoFocus
                            className="text-base md:text-sm"
                            onFocus={(event) =>
                              event.currentTarget.scrollIntoView({ block: "center" })
                            }
                            label="Add a task"
                            value={quickTitle}
                            disabled={createTask.isPending}
                            onChange={(event) => setQuickTitle(event.currentTarget.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" && !createTask.isPending) {
                                event.preventDefault();
                                void submitQuick(date);
                              }
                              if (event.key === "Escape") {
                                closeQuickAdd();
                              }
                            }}
                          />
                          <TaskDifficultyPicker
                            value={quickDifficulty}
                            onChange={setQuickDifficulty}
                            disabled={!online || createTask.isPending}
                          />
                          <div className="flex items-center gap-2">
                            <AppButton
                              className="flex-1"
                              disabled={
                                !online || createTask.isPending || !quickTitle.trim()
                              }
                              onClick={() => void submitQuick(date)}
                            >
                              Create task
                            </AppButton>
                            <AppIconButton
                              label="Cancel quick add"
                              disabled={createTask.isPending}
                              onClick={closeQuickAdd}
                            >
                              <X className="size-5" aria-hidden="true" />
                            </AppIconButton>
                          </div>
                        </div>
                      ) : (
                        <AppButton
                          variant="ghost"
                          disabled={!online}
                          onClick={() => setManualQuickDate(date)}
                        >
                          <Plus className="size-4" />
                          Add a task...
                        </AppButton>
                      )}
                      {!ordered.length && quickDate !== date ? (
                        <AppEmptyState
                          title="Open day"
                          description="No tasks scheduled here."
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : null}
      {query.data && !quickDate && (
        <MobileAddTask
          href={`/weekly?weekStart=${weekStart}&date=${addDate}&quickAdd=1`}
        />
      )}
      {linkedTask ? (
        <TaskDetailSheet
          task={linkedTask}
          open={Boolean(linkedTask)}
          offline={!online}
          pending={mutateTask.isPending}
          conflict={
            mutateTask.isError &&
            typeof mutateTask.error === "object" &&
            mutateTask.error !== null &&
            "status" in mutateTask.error &&
            mutateTask.error.status === 409
          }
          onOpenChange={(open) => !open && closeTask()}
          onOpenRelatedTask={openTask}
          onAction={(task, action, body) => mutateTask.mutate({ task, action, body })}
          onArchive={(task) => {
            mutateTask.mutate({ task, action: "archive" });
            closeTask();
          }}
          onSave={async (task, values) => {
            await mutateTask.mutateAsync({ task, action: "update", body: values });
          }}
        />
      ) : null}
    </main>
  );
}

/**
 * Purpose: Accept only real ISO calendar dates from weekly URL state.
 * Inputs: Candidate URL parameter.
 * Output: Valid date string or null.
 * Side effects: None.
 */
function validDate(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value))
    ? value
    : null;
}
