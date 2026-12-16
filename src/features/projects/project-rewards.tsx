"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MetricGrid } from "@/components/ui/app-panel";
import { AppProgress } from "@/components/ui/app-progress";
import { AppSelect } from "@/components/ui/app-select";
import { AppCheckbox } from "@/components/ui/app-checkbox";
import { AppDisclosure } from "@/components/ui/app-disclosure";
import { Gift, Plus, Wallet } from "lucide-react";
import { AppButton } from "@/components/ui/app-button";
import { AppDialog } from "@/components/ui/app-dialog";
import { AppDatePicker } from "@/components/ui/app-date-picker";
import { AppTimePicker } from "@/components/ui/app-time-picker";
import { AppInput } from "@/components/ui/app-input";
import { AppToast } from "@/components/ui/app-toast";
import { BidiText } from "@/components/shared/bidi-text";
import { apiGet, apiMutation, normalizeApiClientError } from "@/lib/api/client";
import type { CreateTaskRewardInput } from "@/lib/validation/task-rewards";
import type { TaskDto, TaskRewardDto } from "@/types/domain";

/**
 * Purpose: Show the project reward overview or the authorized creation flow.
 * Inputs: Project identity, visible tasks, permission and connection state.
 * Output: Compact reward list and accessible multi-select creation dialog.
 * Side effects: Fetches reward contracts and submits versioned API mutations.
 */
export function ProjectRewards({
  projectId,
  tasks,
  canManage,
  disabled,
  view,
  onClose,
  onCreate,
}: {
  view: "overview" | "create";
  onClose: () => void;
  onCreate?: () => void;
  projectId: string;
  tasks: TaskDto[];
  canManage: boolean;
  disabled: boolean;
}) {
  const client = useQueryClient();
  const expanded = view === "overview";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expanded) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [expanded]);

  const query = useQuery({
    enabled: expanded,
    queryKey: ["project-rewards", projectId],
    queryFn: ({ signal }) =>
      apiGet<TaskRewardDto[]>(`/api/projects/${projectId}/rewards`, signal),
  });
  const ledgerUrl = `/api/projects/${projectId}/rewards/ledger`;
  const ledgerQuery = useQuery({
    enabled: expanded,
    queryKey: ["project-rewards", projectId, "ledger"],
    queryFn: ({ signal }) => apiGet<LedgerData>(ledgerUrl, signal),
  });
  const earnedIds = new Set(ledgerQuery.data?.items.map((entry) => entry.taskId));
  const refresh = async () => {
    await Promise.all(
      [
        "project-rewards",
        "tasks-week",
        "dashboard",
        "activity",
        "task",
        "task-history",
        "task-reward",
        "executive",
        "project-archived-tasks",
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  };
  const action = useMutation({
    mutationFn: ({
      reward,
      action,
    }: {
      reward: TaskRewardDto;
      action: "approve" | "cancel";
    }) =>
      apiMutation("patch", `/api/projects/${projectId}/rewards/${reward.id}`, {
        version: reward.version,
        action,
      }),
    onSuccess: async () => {
      await refresh();
      AppToast("Reward updated", "success");
    },
    onError: (error) => {
      AppToast(normalizeApiClientError(error).message, "error");
      void refresh();
    },
  });
  const allocation = useMutation({
    mutationFn: (input: { reward: TaskRewardDto; taskId: string; amount: number }) =>
      apiMutation("patch", `/api/projects/${projectId}/rewards/ledger`, {
        action: "allocate",
        rewardId: input.reward.id,
        version: input.reward.version,
        taskId: input.taskId,
        amount: input.amount,
      }),
    onSuccess: refresh,
    onError: (e) => AppToast(normalizeApiClientError(e).message, "error"),
  });
  if (view === "create") {
    return (
      <RewardForm
        projectId={projectId}
        tasks={tasks}
        disabled={disabled}
        onClose={onClose}
        onSaved={refresh}
      />
    );
  }
  return (
    <AppDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Task rewards"
      headerExtra={<Gift className="size-5 text-warning" aria-hidden />}
      className="w-[min(96vw,54rem)] overscroll-contain max-sm:[&>div:first-child]:mb-3"
    >
      <div className="grid min-w-0 grid-cols-1 gap-3 pb-1 sm:gap-4">
        {ledgerQuery.isError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 text-sm text-error"
          >
            Internal ledger unavailable.
            <AppButton
              size="sm"
              variant="secondary"
              onClick={() => void ledgerQuery.refetch()}
            >
              Retry
            </AppButton>
          </div>
        )}
        {ledgerQuery.data && (
          <Ledger
            projectId={projectId}
            ledger={ledgerQuery.data}
            canManage={canManage && !disabled}
          />
        )}
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold sm:text-base">
            Rewards{" "}
            {query.data && (
              <span className="text-text-secondary">· {query.data.length}</span>
            )}
          </h3>
          {onCreate && (
            <AppButton size="sm" disabled={disabled} onClick={onCreate}>
              <Plus className="size-4" />
              Add reward
            </AppButton>
          )}
        </div>
        {query.isError ? (
          <div className="mt-3 flex items-center justify-between gap-2 text-sm text-error">
            Rewards unavailable{" "}
            <AppButton size="sm" variant="secondary" onClick={() => void query.refetch()}>
              Retry
            </AppButton>
          </div>
        ) : null}
        {query.isLoading || ledgerQuery.isLoading ? (
          <p className="mt-3 text-sm text-text-secondary" role="status">
            Loading rewards…
          </p>
        ) : null}
        {query.data?.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-lg border-2 border-dashed border-border bg-surface-muted/40 px-4 py-6 text-center">
            <Gift
              className="size-10 rounded-md bg-warning-soft p-2 text-warning"
              aria-hidden
            />
            <p className="font-bold">No rewards yet</p>
            <p className="max-w-md text-sm text-text-secondary">
              {disabled
                ? "This project has no reward allocations."
                : onCreate
                  ? "Add a reward for one task or share it across several tasks."
                  : "Open an unfinished task to set its reward."}
            </p>
          </div>
        ) : null}
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2 [&>article:only-child]:col-span-full">
          {query.data?.map((reward) => {
            const expired =
              reward.status === "ACTIVE" && now > new Date(reward.deadline).getTime();
            return (
              <article
                key={reward.id}
                className="neo-tile grid min-w-0 grid-cols-1 gap-3 p-3 sm:p-4"
                data-reward={reward.status === "ACTIVE" ? "true" : undefined}
              >
                <div className="min-w-0">
                  <h3
                    className="text-base font-bold [overflow-wrap:anywhere]"
                    title={reward.title}
                  >
                    <BidiText>{reward.title}</BidiText>
                  </h3>
                  <p className="mt-1 text-xl font-bold tabular-nums text-warning">
                    {reward.amountToman.toLocaleString()}{" "}
                    <span className="text-xs font-normal text-text-secondary">
                      toman total
                    </span>
                  </p>
                  <p className="mt-2 text-xs leading-5 text-text-secondary">
                    {reward.completedCount}/{reward.taskIds.length} complete · Due{" "}
                    {new Date(reward.deadline).toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-text-primary">
                    {reward.perTask && reward.earnedCount === reward.taskIds.length
                      ? "Recorded in internal ledger"
                      : expired
                        ? "Deadline passed"
                        : reward.status === "APPROVED"
                          ? "Approved · eligible for reward"
                          : reward.status === "CANCELLED"
                            ? "Cancelled"
                            : reward.perTask
                              ? `${reward.earnedCount ?? 0} earned entries`
                              : "Awaiting completion and admin approval"}
                  </p>
                  <AppProgress
                    className="mt-2 bg-surface"
                    indicatorClassName="bg-success"
                    label={reward.title + " progress"}
                    value={
                      reward.taskIds.length
                        ? (reward.completedCount / reward.taskIds.length) * 100
                        : 0
                    }
                  />
                  <AppDisclosure
                    className="mt-3"
                    variant="secondary"
                    label="Task details"
                  >
                    <ul className="mt-1 grid gap-1">
                      {reward.taskIds.map((id) => (
                        <li
                          key={id}
                          className="grid min-w-0 gap-2 border-t border-border py-3 text-sm [overflow-wrap:anywhere]"
                        >
                          {reward.includedTasks.find((task) => task.id === id)?.title ??
                            "Task outside the current board"}
                          {reward.perTask && reward.allocations && (
                            <span>
                              {" "}
                              · {reward.allocations[id]?.toLocaleString()} toman
                            </span>
                          )}
                          {!disabled &&
                            ledgerQuery.data &&
                            !earnedIds.has(id) &&
                            reward.status === "ACTIVE" &&
                            reward.perTask &&
                            reward.allocations && (
                              <form
                                className="flex flex-wrap items-end gap-2"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  allocation.mutate({
                                    reward,
                                    taskId: id,
                                    amount: Number(
                                      new FormData(e.currentTarget).get("amount"),
                                    ),
                                  });
                                }}
                              >
                                <AppInput
                                  key={reward.version}
                                  label="Allocation (toman)"
                                  name="amount"
                                  type="number"
                                  step={1}
                                  min={1}
                                  max={1e12}
                                  required
                                  defaultValue={reward.allocations[id]}
                                />
                                <AppButton
                                  size="sm"
                                  type="submit"
                                  disabled={disabled || allocation.isPending}
                                >
                                  Update allocation
                                </AppButton>
                              </form>
                            )}
                        </li>
                      ))}
                    </ul>
                    {canManage &&
                    reward.status === "ACTIVE" &&
                    (!reward.perTask || !reward.earnedCount) ? (
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2">
                        {!reward.perTask && (
                          <AppButton
                            size="sm"
                            disabled={
                              disabled ||
                              action.isPending ||
                              expired ||
                              reward.completedCount !== reward.taskIds.length
                            }
                            onClick={() => action.mutate({ reward, action: "approve" })}
                          >
                            Approve reward
                          </AppButton>
                        )}
                        <AppButton
                          size="sm"
                          variant="ghost"
                          className="text-error"
                          disabled={disabled || action.isPending}
                          onClick={() => action.mutate({ reward, action: "cancel" })}
                        >
                          Cancel reward
                        </AppButton>
                      </div>
                    ) : null}
                  </AppDisclosure>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </AppDialog>
  );
}

/** Purpose: Collect a total reward and stable task versions. Inputs: Project/tasks and callbacks. Output: Creation dialog. Side effects: Sends one atomic creation request. */
function RewardForm({
  projectId,
  tasks,
  disabled,
  onClose,
  onSaved,
}: {
  projectId: string;
  tasks: TaskDto[];
  disabled: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [custom, setCustom] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("12:00");
  const [selected, setSelected] = useState<Map<string, number>>(new Map());
  const available = tasks.filter(
    (task) => !task.rewardId && !task.archivedAt && task.status !== "DONE",
  );
  const create = useMutation({
    mutationFn: (input: CreateTaskRewardInput) =>
      apiMutation("post", `/api/projects/${projectId}/rewards`, input),
    onSuccess: async () => {
      await onSaved();
      onClose();
      AppToast("Task reward created", "success");
    },
    onError: (error) => AppToast(normalizeApiClientError(error).message, "error"),
  });
  return (
    <AppDialog
      open
      onOpenChange={(value) => {
        if (!value && !create.isPending) onClose();
      }}
      title="Create task reward"
      className="w-[min(96vw,48rem)] sm:p-5"
    >
      <form
        className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled || create.isPending || selected.size < 1) return;
          create.mutate({
            title,
            perTask: true,
            amountToman: custom
              ? [...selected.keys()].reduce(
                  (sum, id) => sum + Number(amounts[id] ?? 0),
                  0,
                )
              : Number(amount),
            deadline: new Date(`${deadline}T${deadlineTime}`).toISOString(),
            tasks: Array.from(selected, ([id, version]) => ({
              id,
              version,
              amountToman: custom ? Number(amounts[id]) : undefined,
            })),
          });
        }}
      >
        <p className="col-span-full hidden text-xs text-text-secondary sm:block">
          Each eligible approval records a whole-toman entry in the internal ledger.
        </p>
        <AppInput
          label="Reward title"
          required
          maxLength={100}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={create.isPending}
        />
        <AppSelect
          label="Allocation method"
          value={custom ? "custom" : "equal"}
          onValueChange={(value) => setCustom(value === "custom")}
          options={[
            { value: "equal", label: "Split total equally" },
            { value: "custom", label: "Set each task amount" },
          ]}
        />
        {!custom && (
          <AppInput
            label="Total amount (toman)"
            type="number"
            min={1}
            max={1_000_000_000_000}
            step={1}
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            disabled={create.isPending}
          />
        )}
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <AppDatePicker
            label="Approval date"
            required
            value={deadline}
            onValueChange={setDeadline}
            disabled={create.isPending}
          />
          <AppTimePicker
            label="Approval time"
            value={deadlineTime}
            onValueChange={(value) => setDeadlineTime(value ?? "12:00")}
            disabled={create.isPending}
          />
          <p className="col-span-2 text-xs text-text-tertiary">
            Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </p>
        </div>
        <fieldset disabled={create.isPending} className="col-span-full min-w-0">
          <legend className="mb-2 text-sm font-medium">
            Select tasks · {selected.size} selected (1–100)
          </legend>
          <div className="max-h-[clamp(5.5rem,calc(92dvh-39rem),14rem)] sm:max-h-[clamp(6rem,calc(92dvh-32rem),15rem)] overflow-y-auto rounded-lg border border-border divide-y divide-border">
            {available.map((task) => (
              <div key={task.id}>
                <AppCheckbox
                  label={task.title}
                  checked={selected.has(task.id)}
                  disabled={
                    create.isPending || (!selected.has(task.id) && selected.size >= 100)
                  }
                  onCheckedChange={(checked) =>
                    setSelected((current) => {
                      const next = new Map(current);
                      if (checked === true) next.set(task.id, task.version);
                      else next.delete(task.id);
                      return next;
                    })
                  }
                />
                {custom && selected.has(task.id) && (
                  <AppInput
                    label={task.title + " (toman)"}
                    type="number"
                    min={1}
                    max={1e12}
                    step={1}
                    required
                    value={amounts[task.id] ?? ""}
                    onChange={(e) =>
                      setAmounts({ ...amounts, [task.id]: e.target.value })
                    }
                  />
                )}
              </div>
            ))}
          </div>
          {available.length < 1 ? (
            <p className="mt-2 text-sm text-text-secondary">
              Create an unfinished task without an existing reward.
            </p>
          ) : null}
        </fieldset>
        <AppButton
          type="submit"
          className="col-span-full"
          disabled={disabled || create.isPending || selected.size < 1}
        >
          {create.isPending ? "Creating…" : `Create reward for ${selected.size} tasks`}
        </AppButton>
      </form>
    </AppDialog>
  );
}

type LedgerData = {
  budget: number;
  configuredBudget: number | null;
  allocated: number;
  earned: number;
  remaining: number;
  unallocated: number;
  eligible: number;
  completed: number;
  items: {
    taskId: string;
    title: string;
    net: number;
    approvedBy: string;
    earnedAt: string;
  }[];
  adjustments: { id: string; taskId: string; deltaToman: number; reason: string }[];
};
function Ledger({
  projectId,
  canManage,
  ledger,
}: {
  projectId: string;
  canManage: boolean;
  ledger: LedgerData;
}) {
  const url = `/api/projects/${projectId}/rewards/ledger`,
    client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiMutation("patch", url, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["project-rewards", projectId] });
      for (const key of ["activity", "executive", "task-reward", "task-activity"])
        void client.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => AppToast(normalizeApiClientError(e).message, "error"),
  });
  const [correctionId, setCorrectionId] = useState(() => crypto.randomUUID());
  const [entry, setEntry] = useState("");
  return (
    <>
      <MetricGrid
        className="gap-2 sm:gap-3 [&_dd]:text-start [&_dd]:text-sm sm:[&_dd]:text-base [&>div]:p-2.5"
        items={[
          { label: "Budget · toman", value: ledger.budget.toLocaleString() },
          {
            label: "Allocated",
            value: ledger.allocated.toLocaleString(),
            tone: "bg-info-soft text-info border-info/35",
          },
          {
            label: "Earned",
            value: ledger.earned.toLocaleString(),
            tone: "bg-success-soft text-success border-success/35",
          },
          {
            label: "Remaining",
            value: ledger.remaining.toLocaleString(),
            tone: "bg-warning-soft text-warning border-warning/35",
          },
        ]}
      />
      <AppDisclosure
        className="rounded-md border-2 border-border bg-surface-muted/60 p-1"
        label={
          <>
            <Wallet className="size-4 text-brand" />
            Internal ledger
          </>
        }
      >
        <div className="grid min-w-0 grid-cols-1 gap-3 px-2 pb-2">
          <p className="text-sm text-text-secondary">
            {ledger.unallocated.toLocaleString()} unallocated · {ledger.completed} of{" "}
            {ledger.eligible} eligible tasks completed
          </p>
          {canManage && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate({
                  action: "budget",
                  amount: Number(new FormData(e.currentTarget).get("budget")),
                  previous: ledger.configuredBudget,
                });
              }}
            >
              <AppInput
                key={ledger.budget}
                label="Project budget (toman)"
                name="budget"
                type="number"
                min={ledger.allocated}
                step={1}
                defaultValue={ledger.budget}
                required
              />
              <AppButton type="submit" disabled={mutation.isPending}>
                Set budget
              </AppButton>
            </form>
          )}
          {ledger.items.map((item) => (
            <p key={item.taskId} className="break-words text-sm">
              {item.title} · {item.net.toLocaleString()} toman ·{" "}
              {new Date(item.earnedAt).toLocaleString()}
            </p>
          ))}
          {ledger.adjustments.map((a) => (
            <p key={a.id} className="text-xs">
              Correction · {a.deltaToman.toLocaleString()} toman · {a.reason}
            </p>
          ))}
          {canManage && ledger.items.length > 0 && (
            <form
              className="grid items-end gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  fields = new FormData(form);
                mutation.mutate(
                  {
                    action: "adjust",
                    id: correctionId,
                    taskId: fields.get("taskId"),
                    delta: Number(fields.get("delta")),
                    reason: fields.get("reason"),
                  },
                  {
                    onSuccess: () => {
                      setCorrectionId(crypto.randomUUID());
                      setEntry("");
                      form.reset();
                    },
                  },
                );
              }}
            >
              <AppSelect
                name="taskId"
                label="Earned entry"
                value={
                  ledger.items.some((item) => item.taskId === entry)
                    ? entry
                    : (ledger.items[0]?.taskId ?? "")
                }
                onValueChange={setEntry}
                options={ledger.items.map((item) => ({
                  value: item.taskId,
                  label: item.title,
                }))}
              />
              <AppInput
                label="Correction (signed toman)"
                name="delta"
                type="number"
                step={1}
                required
              />
              <AppInput
                label="Correction reason"
                name="reason"
                maxLength={500}
                required
              />
              <AppButton type="submit" disabled={mutation.isPending}>
                Record correction
              </AppButton>
            </form>
          )}
        </div>
      </AppDisclosure>
    </>
  );
}
