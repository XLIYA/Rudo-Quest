"use client";
import { projectAccessRole } from "@/lib/project-roles";
import { taskStep } from "@/lib/task-workflow";

import { ActivityFeedItem } from "@/components/shared/activity-feed-item";

import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Play,
  Archive,
  RotateCcw,
  AlertCircle,
  ClipboardList,
  CalendarDays,
  Users,
  History,
  Link2,
  Workflow,
  Shapes,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppToast } from "./app-toast";
import { TaskRewardEditor } from "./task-reward-editor";
import { apiGet, apiMutation, normalizeApiClientError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { useAllProjects } from "@/features/projects/project-hooks";
import {
  type ProjectIconKey,
  type ProfileSummary,
  type TaskDto,
  type TaskPriority,
  type TaskType,
} from "@/types/domain";
import { ProjectIconPicker } from "@/features/projects/project-pickers";
import { AppButton } from "./app-button";
import { AppConfirmDialog } from "./app-confirm-dialog";
import { TaskPlanFields } from "./task-plan-fields";
import { AppPanel } from "./app-panel";
import { AppDisclosure } from "./app-disclosure";
import { BidiText } from "@/components/shared/bidi-text";
import { BoundedCardList } from "@/components/shared/bounded-card-list";
import { AppInput } from "./app-input";
import { AppSelect } from "./app-select";
import { AppDialog } from "./app-dialog";
import { AppStateLogo } from "./app-empty-state";
import { AppTextarea } from "./app-textarea";

import { TaskAssigneeCombobox } from "./task-assignee-combobox";
import { TaskAttachments } from "./task-attachments";
import { StorySubtasks } from "./story-subtasks";
import { TaskClassification, StatusBadge } from "./task-classification";

import { TaskDifficulty } from "./task-difficulty";

type TaskDraft = {
  title: string;
  description: string | null;
  deadlineAt?: string | null;
  scheduledDate: string;
  scheduledTime: string | null;
  projectId: string | null;
  assigneeId: string | null;
  additionalAssigneeIds?: string[];
  people?: ProfileSummary[];
  iconKey: ProjectIconKey | null;
  taskType: TaskType;
  priority: TaskPriority;
  difficulty: number;
  version: number;
};

export type TaskDetailAction =
  "move" | "start" | "complete" | "reopen" | "pending_review";

/**
 * Payload sent to onSave. Viewers without detail-edit rights may submit an
 * assignment-only change, so a partial field set must be representable.
 */
export type TaskDetailSaveValues = Partial<Omit<TaskDraft, "version">> & {
  version: number;
};

export type TaskDetailSheetProps = {
  task: TaskDto | null;
  open: boolean;
  offline?: boolean;
  pending?: boolean;
  conflict?: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (task: TaskDto, values: TaskDetailSaveValues) => Promise<void>;
  onAction: (
    task: TaskDto,
    action: TaskDetailAction,
    body?: Record<string, unknown>,
  ) => void;
  onArchive: (task: TaskDto) => void;
  onOpenRelatedTask: (task: TaskDto) => void;
};

/**
 * Purpose: Create an editable snapshot from the latest versioned task DTO.
 * Inputs: Current task.
 * Output: Form draft with normalized time and assignee values.
 * Side effects: None.
 */
function toDraft(task: TaskDto): TaskDraft {
  return {
    title: task.title,
    description: task.description,
    deadlineAt: task.deadlineAt ?? null,
    scheduledDate: task.scheduledDate,
    scheduledTime: task.scheduledTime?.slice(0, 5) ?? null,
    projectId: task.projectId,
    assigneeId: task.assignee?.id ?? null,
    people: task.assignees ?? (task.assignee ? [task.assignee] : []),
    iconKey: task.iconKey,
    taskType: task.taskType,
    priority: task.priority,
    difficulty: task.difficulty,
    version: task.version,
  };
}

/**
 * Purpose: Select between personal scope and active editable projects.
 * Inputs: Current project, controlled change handler, and disabled state.
 * Output: Project select UI with loading state.
 * Side effects: Reads the shared projects query via useAllProjects.
 */
function ProjectCombobox({
  value,
  current,
  onChange,
  disabled,
}: {
  value: string | null;
  current: TaskDto["project"];
  onChange: (value: string | null) => void;
  disabled: boolean;
}) {
  const projectsQuery = useAllProjects();

  const options = [
    { value: "__personal__", label: "Personal task" },
    ...(projectsQuery.data
      ?.filter(
        (project) => !project.archivedAt && projectAccessRole(project) !== "VIEWER",
      )
      .map((project) => ({
        value: project.id,
        label: project.title,
      })) ?? []),
  ];

  if (current && current.id === value && !options.some((o) => o.value === value))
    options.push({ value: current.id, label: current.title });
  return (
    <AppSelect
      label="Project"
      value={value ?? "__personal__"}
      onValueChange={(next) => onChange(next === "__personal__" ? null : next)}
      options={options}
      disabled={disabled || projectsQuery.isLoading || projectsQuery.isError}
      placeholder={
        projectsQuery.isError ? "Failed to load projects" : "Loading projects…"
      }
    />
  );
}

/**
 * Purpose: Render editable task data and immediately persistent state actions in a responsive sheet.
 * Inputs: Selected task, offline state, save/action/archive callbacks, and open state.
 * Output: Accessible centered task dialog.
 * Side effects: Reads fresh task/activity data and invokes mutation callbacks.
 * Failure behavior: Parent mutation errors roll back through TanStack Query and keep the sheet open.
 */
export function TaskDetailSheet({
  task,
  open,
  offline = false,
  pending = false,
  conflict = false,
  onOpenChange,
  onSave,
  onAction,
  onArchive,
  onOpenRelatedTask,
}: TaskDetailSheetProps) {
  const [reason, setReason] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [deleting, setDeleting] = useState(false);
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: (target: TaskDto) =>
      apiMutation("delete", "/api/tasks/" + target.id + "?permanent=true", {
        version: target.version,
      }),
    onSuccess: () => {
      onOpenChange(false);
      void client.invalidateQueries();
      AppToast("Task deleted", "success");
    },
    onError: (e) => AppToast(normalizeApiClientError(e).message, "error"),
  });
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [saving, setSaving] = useState(false);
  // The draft is keyed to the task identity only. Version bumps from
  // optimistic updates or background refetches must not discard unsaved
  // edits; the field values below keep precedence over a refetched task,
  // matching the save-failure retention path.
  const [draftState, setDraftState] = useState<{
    taskId: string;
    draft: TaskDraft;
  } | null>(null);
  const taskQuery = useQuery({
    queryKey: queryKeys.task(task?.id ?? ""),
    queryFn: ({ signal }) => apiGet<TaskDto>(`/api/tasks/${task?.id}`, signal),
    enabled: open && Boolean(task?.id),
  });
  const activeTask = taskQuery.data ?? task;
  const reward = useQuery({
    queryKey: ["task-reward", activeTask?.id, activeTask?.version],
    queryFn: ({ signal }) =>
      apiGet<{
        title: string;
        group: boolean;
        version: number;
        editable: boolean;
        allocated: number;
        earned: number;
      } | null>(`/api/tasks/${activeTask?.id}/reward`, signal),
    enabled: open && Boolean(activeTask?.rewardId),
  });
  const activity = useQuery({
    queryKey: ["task-activity", activeTask?.id],
    queryFn: ({ signal }) =>
      apiGet<
        {
          id: string;
          actor: ProfileSummary | null;
          label: string;
          createdAt: string;
          metadata?: Record<string, unknown>;
        }[]
      >(`/api/tasks/${activeTask?.id}/activity`, signal),
    enabled: open && Boolean(activeTask?.id),
  });

  const draft = activeTask
    ? draftState?.taskId === activeTask.id
      ? draftState.draft
      : toDraft(activeTask)
    : null;

  if (!activeTask || !draft) return null;
  const archivedReadOnly = Boolean(activeTask.archivedAt || activeTask.projectArchived);
  const detailsDisabled =
    archivedReadOnly || offline || saving || !activeTask.permissions.canEditDetails;
  // Members may reassign project tasks without broader edit rights, so the
  // assignee combobox follows canAssign instead of the whole-pane gate.
  const assigneeDisabled =
    archivedReadOnly || offline || saving || !activeTask.permissions.canAssign;
  const transitionsDisabled =
    archivedReadOnly || offline || saving || !activeTask.permissions.canTransition;
  /**
   * Purpose: Update one draft field while retaining its task identity.
   * Inputs: Draft key and typed replacement value.
   * Output: Void.
   * Side effects: Updates local form state.
   */
  const update = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) =>
    setDraftState((current) => ({
      taskId: activeTask.id,
      draft: {
        ...(current?.taskId === activeTask.id ? current.draft : draft),
        [key]: value,
      },
    }));

  /**
   * Purpose: Normalize and submit the latest editable task draft.
   * Inputs: Form submission event.
   * Output: Void.
   * Side effects: Prevents navigation and invokes the versioned save callback.
   * Business rule: Viewers who may only assign send an assignment-only patch
   * so the server accepts the update under the member assignment policy.
   */
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { people, ...fields } = draft;
      const nextAssigneeId = draft.projectId
        ? (people?.[0]?.id ?? null)
        : activeTask.createdBy.id;
      const additionalAssigneeIds = draft.projectId
        ? (people?.slice(1).map((p) => p.id) ?? [])
        : [];
      const values: TaskDetailSaveValues =
        !activeTask.permissions.canEditDetails && activeTask.permissions.canAssign
          ? { version: draft.version, assigneeId: nextAssigneeId, additionalAssigneeIds }
          : {
              ...fields,
              additionalAssigneeIds,
              title: draft.title.trim(),
              description: draft.description?.trim() || null,
              scheduledTime: draft.scheduledTime || null,
              assigneeId: nextAssigneeId,
              version: draft.version,
            };
      await onSave(activeTask, values);
      onOpenChange(false);
    } catch {
      // The mutation hook owns error presentation; preserve the draft for retry.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Task details"
        className="w-[min(96vw,70rem)] bg-background scroll-pt-32"
        headerExtra={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={activeTask.status} />
            <TaskClassification taskType={draft.taskType} priority={draft.priority} />
            <TaskDifficulty value={draft.difficulty} />
          </div>
        }
      >
        <form className="grid min-w-0 grid-cols-1 gap-4" onSubmit={submit}>
          {!activeTask.permissions.canEditDetails ? (
            <p className="rounded-md border border-border bg-surface-muted p-3 text-sm text-text-secondary">
              {activeTask.status === "COMPLETE"
                ? "Review approved. Return the task to an earlier stage to edit its details."
                : activeTask.status === "DONE"
                  ? "This task is done. Reopen it before making changes."
                  : activeTask.permissions.canAssign
                    ? "You can update the assignee, but only the assignee or a project manager can edit the other details."
                    : "You can view this task, but only its assignee or a project manager can edit it."}
            </p>
          ) : null}
          {archivedReadOnly ? (
            <p className="rounded-md border border-border bg-surface-muted p-3 text-sm text-text-secondary">
              This task is archived. Restore it from Task history before making changes.
            </p>
          ) : null}
          {conflict || draft.version !== activeTask.version ? (
            <p
              role="alert"
              className="rounded-md border border-warning bg-warning-soft p-3 text-sm text-text-primary"
            >
              This task changed. Your draft is preserved. Review your edits before
              applying them to the latest version.
              <AppButton
                type="button"
                variant="secondary"
                disabled={pending || saving}
                onClick={() => update("version", activeTask.version)}
              >
                Use latest version
              </AppButton>
            </p>
          ) : null}
          <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="grid min-w-0 grid-cols-1 content-start gap-4">
              <AppPanel
                title="Task information"
                icon={<ClipboardList className="size-5" />}
              >
                <AppInput
                  className="font-semibold"
                  required
                  label="Title"
                  maxLength={140}
                  value={draft.title}
                  onChange={(event) => update("title", event.currentTarget.value)}
                  disabled={detailsDisabled}
                  autoFocus
                />
                <AppTextarea
                  label="Description"
                  maxLength={5000}
                  value={draft.description ?? ""}
                  onChange={(event) => update("description", event.currentTarget.value)}
                  disabled={detailsDisabled}
                  rows={4}
                />
              </AppPanel>
              <AppPanel
                title="Planning"
                icon={<CalendarDays className="size-5" />}
                bodyClassName="sm:grid-cols-2 items-start"
              >
                <TaskPlanFields
                  taskType={draft.taskType}
                  priority={draft.priority}
                  difficulty={draft.difficulty}
                  disabled={detailsDisabled}
                  lockType={Boolean(activeTask.parentTaskId)}
                  deadline={
                    draft.deadlineAt
                      ? new Date(
                          Date.parse(draft.deadlineAt) -
                            new Date(draft.deadlineAt).getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 16)
                      : ""
                  }
                  scheduledDate={draft.scheduledDate}
                  scheduledTime={draft.scheduledTime}
                  setTaskType={(v) => update("taskType", v)}
                  setPriority={(v) => update("priority", v)}
                  setDifficulty={(v) => update("difficulty", v)}
                  setDeadline={(v) =>
                    update("deadlineAt", v ? new Date(v).toISOString() : null)
                  }
                  setScheduledDate={(v) => update("scheduledDate", v)}
                  setScheduledTime={(v) => update("scheduledTime", v)}
                />
              </AppPanel>
              <AppPanel
                title="Assignment"
                icon={<Users className="size-5" />}
                bodyClassName="sm:grid-cols-2 items-start"
              >
                <ProjectCombobox
                  current={activeTask.project}
                  value={draft.projectId}
                  onChange={(value) => {
                    update("projectId", value);
                    update("people", []);
                  }}
                  disabled={detailsDisabled}
                />
                <TaskAssigneeCombobox
                  key={`${activeTask.id}:${draft.projectId ?? "personal"}`}
                  value={draft.people?.[0]?.id ?? null}
                  currentAssignee={null}
                  selected={draft.people}
                  onSelectMany={(value) => update("people", value)}
                  projectId={draft.projectId}
                  onChange={(_, p) => update("people", p ? [p] : [])}
                  disabled={assigneeDisabled}
                />
                <AppDisclosure
                  className="sm:col-span-2"
                  triggerClassName="bg-surface-muted"
                  label={
                    <>
                      <Shapes className="size-4" />
                      Task icon
                    </>
                  }
                >
                  <ProjectIconPicker
                    clearable
                    value={draft.iconKey}
                    onChange={(value) => update("iconKey", value)}
                    disabled={detailsDisabled}
                  />
                </AppDisclosure>
              </AppPanel>
              {!archivedReadOnly &&
                activeTask.status !== "DONE" &&
                activeTask.status !== "COMPLETE" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                    <AppButton
                      type="submit"
                      aria-label="Save changes"
                      disabled={
                        (detailsDisabled && assigneeDisabled) ||
                        pending ||
                        saving ||
                        !draft.title.trim()
                      }
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      {saving ? "Saving…" : "Save changes"}
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="danger"
                      className="col-span-full sm:col-span-1"
                      disabled={offline || pending || !activeTask.permissions.canArchive}
                      onClick={() => setConfirmArchive(true)}
                    >
                      <Archive className="size-4" aria-hidden="true" />
                      Archive
                    </AppButton>
                  </div>
                )}
              {(activeTask.status === "DONE" || activeTask.status === "COMPLETE") &&
                !archivedReadOnly &&
                activeTask.permissions.canArchive && (
                  <AppButton
                    variant="secondary"
                    disabled={offline || pending}
                    onClick={() => setConfirmArchive(true)}
                  >
                    <Archive className="size-4" />
                    Archive
                  </AppButton>
                )}
              {activeTask.permissions.canDelete && !activeTask.projectArchived && (
                <AppButton
                  variant="danger"
                  disabled={offline || pending || remove.isPending}
                  onClick={() => setDeleting(true)}
                >
                  Delete task
                </AppButton>
              )}
            </div>
            <aside className="grid min-w-0 grid-cols-1 content-start gap-4">
              <AppPanel
                title="Workflow"
                icon={<Workflow className="size-5" />}
                action={
                  <span className="text-xs text-text-secondary">
                    v{activeTask.version}
                  </span>
                }
              >
                {!archivedReadOnly &&
                  (activeTask.status !== "DONE" ||
                    activeTask.permissions.canTransition) && (
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 [&>button]:px-2 [&>button]:gap-1">
                      {activeTask.projectId && activeTask.permissions.canTransition && (
                        <AppSelect
                          className="col-span-full"
                          label="Task status"
                          value={activeTask.status}
                          options={[
                            { value: "TODO", label: "To do" },
                            { value: "IN_PROGRESS", label: "In progress" },
                            { value: "PENDING_REVIEW", label: "Pending review" },
                            ...(activeTask.status === "DONE"
                              ? [{ value: "DONE", label: "Done" }]
                              : []),
                            ...(activeTask.status === "COMPLETE" ||
                            (activeTask.status === "PENDING_REVIEW" &&
                              activeTask.permissions.canApprove)
                              ? [{ value: "COMPLETE", label: "Complete" }]
                              : []),
                          ]}
                          disabled={transitionsDisabled || pending}
                          onValueChange={(status) => {
                            if (status !== activeTask.status)
                              onAction(activeTask, "move", { status });
                          }}
                        />
                      )}
                      {activeTask.status === "TODO" && (
                        <AppButton
                          disabled={transitionsDisabled || pending}
                          variant="secondary"
                          onClick={() => onAction(activeTask, "start")}
                        >
                          <Play className="size-4" />
                          Start
                        </AppButton>
                      )}
                      {(activeTask.status === "TODO" ||
                        activeTask.status === "IN_PROGRESS") && (
                        <AppButton
                          disabled={transitionsDisabled || pending}
                          variant="secondary"
                          onClick={() => onAction(activeTask, "pending_review")}
                        >
                          <AlertCircle className="size-4" />
                          Pending Review
                        </AppButton>
                      )}
                      {activeTask.status !== "DONE" &&
                        (!activeTask.projectId ||
                          ((activeTask.status === "PENDING_REVIEW" ||
                            activeTask.status === "COMPLETE") &&
                            activeTask.permissions.canApprove)) && (
                          <AppButton
                            disabled={transitionsDisabled || pending}
                            onClick={() => {
                              const { mutation } = taskStep(activeTask);
                              onAction(
                                activeTask,
                                mutation.action,
                                "body" in mutation ? mutation.body : undefined,
                              );
                            }}
                          >
                            {taskStep(activeTask).label}
                          </AppButton>
                        )}
                      {activeTask.projectId &&
                        activeTask.status === "PENDING_REVIEW" &&
                        activeTask.permissions.canApprove && (
                          <div className="col-span-full grid gap-2 sm:grid-cols-[1fr_auto]">
                            <AppInput
                              label="Reason for rejection"
                              value={reason}
                              maxLength={500}
                              onChange={(e) => setReason(e.target.value)}
                            />
                            <AppButton
                              variant="secondary"
                              disabled={transitionsDisabled || pending || !reason.trim()}
                              onClick={() =>
                                onAction(activeTask, "move", {
                                  status:
                                    activeTask.previousStatus === "TODO"
                                      ? "TODO"
                                      : "IN_PROGRESS",
                                  reason,
                                })
                              }
                            >
                              Reject review
                            </AppButton>
                          </div>
                        )}
                      {activeTask.status === "DONE" &&
                      activeTask.permissions.canTransition ? (
                        <AppButton
                          type="button"
                          variant="secondary"
                          disabled={transitionsDisabled || pending}
                          onClick={() => onAction(activeTask, "reopen")}
                        >
                          <RotateCcw className="size-4" aria-hidden="true" />
                          Reopen
                        </AppButton>
                      ) : null}
                    </div>
                  )}
                <AppButton
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        new URL("/tasks/" + activeTask.id, location.origin).href,
                      );
                      setCopyStatus("Link copied");
                    } catch {
                      setCopyStatus(
                        new URL("/tasks/" + activeTask.id, location.origin).href,
                      );
                    }
                  }}
                >
                  <Link2 className="size-4" />
                  Copy task link
                </AppButton>
                {copyStatus && (
                  <p role="status" className="break-all text-xs">
                    {copyStatus}
                  </p>
                )}
                <dl className="grid min-w-0 grid-cols-1 gap-2 rounded-md border border-border bg-surface p-3 text-sm shadow-[var(--shadow-surface)]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-text-secondary">Assignee</dt>
                    <dd>
                      <BidiText>
                        {draft.people?.map((p) => p.displayName).join(", ") ||
                          "Unassigned"}
                      </BidiText>
                    </dd>
                  </div>
                  {activeTask.completedAt && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-text-secondary">Completed</dt>
                      <dd className="font-mono text-xs">
                        {new Date(activeTask.completedAt).toLocaleString()}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-text-secondary">Created by</dt>
                    <dd>
                      <BidiText>{activeTask.createdBy.displayName}</BidiText>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-text-secondary">Created</dt>
                    <dd className="font-mono text-xs">
                      {new Date(activeTask.createdAt).toLocaleString()}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-text-secondary">Last updated</dt>
                    <dd className="font-mono text-xs">
                      {new Date(activeTask.updatedAt).toLocaleString()}
                    </dd>
                  </div>
                </dl>
                {activeTask.projectId &&
                  !archivedReadOnly &&
                  activeTask.status !== "DONE" &&
                  (!activeTask.rewardId || reward.data?.editable) && (
                    <TaskRewardEditor
                      key={
                        activeTask.id +
                        ":" +
                        activeTask.version +
                        ":" +
                        reward.data?.version
                      }
                      task={activeTask}
                      reward={reward.data}
                      disabled={offline || pending}
                    />
                  )}
                {activeTask.rewardId && reward.data && (
                  <section>
                    <h2 className="text-sm font-semibold">
                      <BidiText>{reward.data.title}</BidiText>
                    </h2>
                    <p className="text-xs">
                      {reward.data.group ? "Group reward" : "Internal reward"} ·{" "}
                      {reward.data.allocated.toLocaleString()} allocated ·{" "}
                      {reward.data.earned.toLocaleString()} earned (toman)
                    </p>
                  </section>
                )}
              </AppPanel>
              <AppPanel title="Activity history" icon={<History className="size-5" />}>
                {activity.isLoading ? (
                  <p className="text-sm text-text-tertiary">Loading activity…</p>
                ) : null}
                {activity.isError ? (
                  <p role="alert" className="flex items-center gap-2 text-sm text-error">
                    <AppStateLogo size={32} />
                    Activity history could not be loaded.
                  </p>
                ) : null}
                {activity.data?.length ? (
                  <BoundedCardList
                    label="Task activity"
                    className="max-h-[min(46dvh,26rem)]"
                  >
                    {activity.data.map((event) => (
                      <ActivityFeedItem key={event.id} event={event} compact />
                    ))}
                  </BoundedCardList>
                ) : null}
                {!activity.isLoading && !activity.isError && !activity.data?.length ? (
                  <p className="flex items-center gap-2 text-sm text-text-tertiary">
                    <AppStateLogo size={32} />
                    No activity yet.
                  </p>
                ) : null}
              </AppPanel>
            </aside>
          </div>
        </form>
        {activeTask.taskType === "STORY" && !activeTask.parentTaskId ? (
          <div className="mt-5">
            <StorySubtasks
              story={activeTask}
              offline={offline}
              onOpenTask={onOpenRelatedTask}
            />
          </div>
        ) : null}
        <TaskAttachments task={activeTask} open={open} offline={offline} />
      </AppDialog>
      <AppConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete task permanently?"
        description="This removes the task, its subtasks, files and reward records. This cannot be undone."
        confirmLabel="Delete task"
        onConfirm={() => {
          setDeleting(false);
          remove.mutate(activeTask);
        }}
      />
      <AppConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="Archive task?"
        description="The task will leave normal weekly and dashboard views, but its history will be preserved."
        confirmLabel="Archive task"
        onConfirm={() => {
          setConfirmArchive(false);
          onArchive(activeTask);
        }}
      />
    </>
  );
}
