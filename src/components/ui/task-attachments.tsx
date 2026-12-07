"use client";

import dynamic from "next/dynamic";
import { FileText, Link2, Paperclip, Plus, Trash2, X } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  useCreateTaskLinkAttachment,
  useDeleteTaskAttachment,
  useTaskAttachments,
  useUploadTaskAttachment,
} from "@/features/tasks/task-attachment-hooks";
import type { TaskAttachmentDto, TaskDto } from "@/types/domain";
import { AppDisclosure } from "./app-disclosure";
import { AppFileButton } from "./app-file-button";
import { AppButton } from "./app-button";
import { AppConfirmDialog } from "./app-confirm-dialog";
import { AppInput } from "./app-input";
import { AppSkeleton } from "./app-skeleton";
import { AppStateLogo } from "./app-empty-state";

const VoiceRecorder = dynamic(
  () => import("./voice-recorder").then((m) => m.VoiceRecorder),
  { ssr: false },
);
const accept =
  ".jpg,.jpeg,.png,.webp,.gif,.avif,.pdf,.txt,.csv,.md,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.gz,.tar";

function formatBytes(value: number | null): string {
  if (!value) return "";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KiB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MiB`;
}

export function TaskAttachments({
  task,
  open,
  offline,
}: {
  task: TaskDto;
  open: boolean;
  offline: boolean;
}) {
  const attachments = useTaskAttachments(task.id, open);
  const createLink = useCreateTaskLinkAttachment(task.id);
  const upload = useUploadTaskAttachment(task.id);
  const remove = useDeleteTaskAttachment(task.id);

  const [addingLink, setAddingLink] = useState(false);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [pendingDelete, setPendingDelete] = useState<TaskAttachmentDto | null>(null);
  const editable = task.permissions.canEditDetails && !task.archivedAt;

  const submitLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    try {
      await createLink.mutateAsync({ label: linkLabel.trim(), url: linkUrl.trim() });
      setLinkLabel("");
      setLinkUrl("");
      setAddingLink(false);
    } catch {
      // Keep the draft visible for correction or retry.
    }
  };

  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) await upload.mutateAsync(file).catch(() => undefined);
  };

  return (
    <section className="mt-5 grid gap-4 rounded-lg border border-border bg-surface-muted/35 p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Paperclip className="size-4" aria-hidden="true" />
            Attachments
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Private files up to 10 MiB, or external http(s) references.
          </p>
        </div>
        {editable ? (
          <div className="flex flex-wrap gap-2">
            <AppFileButton
              label="Choose attachment file"
              accept={accept}
              onChange={selectFile}
              disabled={offline || upload.isPending}
            >
              {upload.isPending ? "Uploading…" : "Upload file"}
            </AppFileButton>
            <AppButton
              variant="secondary"
              size="sm"
              disabled={offline}
              onClick={() => setAddingLink((current) => !current)}
            >
              {addingLink ? (
                <X className="size-4" aria-hidden="true" />
              ) : (
                <Plus className="size-4" aria-hidden="true" />
              )}
              {addingLink ? "Cancel" : "Add link"}
            </AppButton>
          </div>
        ) : null}
      </header>

      <AppDisclosure label="Voice attachments" className="neo-tile p-2">
        {editable && (
          <div className="grid gap-2">
            <VoiceRecorder
              disabled={offline || upload.isPending}
              onUpload={(file) => upload.mutateAsync(file)}
            />
            <AppInput
              type="file"
              label="Choose audio file"
              aria-label="Choose audio file"
              className="min-w-0 max-w-full py-2 text-xs file:mr-2 file:cursor-pointer file:font-semibold file:text-brand"
              accept=".webm,.ogg,.opus,.m4a,.mp4,.wav"
              onChange={selectFile}
              disabled={offline || upload.isPending}
            />
            {upload.isPending && <p role="status">Uploading audio…</p>}
          </div>
        )}
        {attachments.data
          ?.filter((a) => a.mimeType?.startsWith("audio/"))
          .map((a) => (
            <article
              key={a.id}
              className="my-2 grid min-w-0 gap-2 rounded-md border border-border p-3"
            >
              <strong className="break-all text-sm">{a.label}</strong>
              <p className="text-xs">
                {a.createdBy.displayName} · {new Date(a.createdAt).toLocaleString()}
              </p>
              {a.downloadUrl ? (
                <VoicePlayer
                  label={a.label}
                  src={a.downloadUrl}
                  refresh={() => void attachments.refetch()}
                />
              ) : (
                <p>Audio unavailable</p>
              )}
              {editable && (
                <AppButton
                  size="sm"
                  variant="ghost"
                  disabled={offline || remove.isPending}
                  onClick={() => setPendingDelete(a)}
                >
                  Delete recording
                </AppButton>
              )}
            </article>
          ))}
      </AppDisclosure>
      {addingLink ? (
        <form
          className="grid gap-3 rounded-md border border-border bg-surface p-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)_auto] sm:items-end"
          onSubmit={submitLink}
        >
          <AppInput
            label="Link label"
            value={linkLabel}
            onChange={(event) => setLinkLabel(event.currentTarget.value)}
            maxLength={140}
            required
            disabled={createLink.isPending}
          />
          <AppInput
            label="URL"
            type="url"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.currentTarget.value)}
            maxLength={2048}
            placeholder="https://…"
            required
            disabled={createLink.isPending}
          />
          <AppButton
            type="submit"
            disabled={createLink.isPending || !linkLabel.trim() || !linkUrl.trim()}
          >
            Add link
          </AppButton>
        </form>
      ) : null}

      {attachments.isLoading ? <AppSkeleton className="h-20" /> : null}
      {attachments.isError ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-error">
          <AppStateLogo size={32} />
          Attachments could not be loaded.
        </p>
      ) : null}
      {!attachments.isLoading && !attachments.isError && !attachments.data?.length ? (
        <p className="flex items-center gap-2 rounded-md border border-dashed border-border p-3 text-sm text-text-tertiary">
          <AppStateLogo size={32} />
          No attachments yet.
        </p>
      ) : null}
      {attachments.data?.length ? (
        <ul className="grid gap-2">
          {attachments.data
            .filter((a) => !a.mimeType?.startsWith("audio/"))
            .map((attachment) => {
              const href =
                attachment.kind === "LINK" ? attachment.url : attachment.downloadUrl;
              return (
                <li
                  key={attachment.id}
                  className="flex min-w-0 items-center gap-3 rounded-md border border-border bg-surface p-3"
                >
                  {attachment.kind === "LINK" ? (
                    <Link2 className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  ) : (
                    <FileText className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    {href ? (
                      <a
                        className="block truncate font-medium text-brand underline-offset-4 hover:underline"
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {attachment.label}
                      </a>
                    ) : (
                      <span className="block truncate font-medium">
                        {attachment.label}
                      </span>
                    )}
                    <p className="truncate text-xs text-text-tertiary">
                      {attachment.kind === "FILE"
                        ? `${attachment.mimeType ?? "File"} · ${formatBytes(attachment.sizeBytes)}`
                        : attachment.url}
                    </p>
                  </div>
                  {editable ? (
                    <AppButton
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${attachment.label}`}
                      disabled={offline || remove.isPending}
                      onClick={() => setPendingDelete(attachment)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </AppButton>
                  ) : null}
                </li>
              );
            })}
        </ul>
      ) : null}
      <AppConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(next) => !next && setPendingDelete(null)}
        title="Delete attachment?"
        description="This removes the attachment from the task. Uploaded files cannot be recovered."
        confirmLabel="Delete attachment"
        onConfirm={() => {
          if (pendingDelete) remove.mutate(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </section>
  );
}

function VoicePlayer({
  label,
  src,
  refresh,
}: {
  label: string;
  src: string;
  refresh: () => void;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [duration, setDuration] = useState(0);
  return (
    <div className="grid gap-1">
      <audio
        ref={player}
        controls
        preload="metadata"
        aria-label={label}
        src={src}
        className="w-full min-w-0"
        onLoadedMetadata={(e) => {
          setFailed(false);
          if (Number.isFinite(e.currentTarget.duration))
            setDuration(e.currentTarget.duration);
        }}
        onEnded={(e) => setDuration(e.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
      <div className="flex items-center gap-2">
        <AppButton
          size="sm"
          variant="ghost"
          onClick={() => {
            const audio = player.current;
            if (audio) {
              audio.currentTime = 0;
              void audio.play().catch(() => setFailed(true));
            }
          }}
        >
          Replay
        </AppButton>
        {duration > 0 && (
          <span className="font-mono text-xs">
            {Math.floor(duration / 60)}:
            {Math.floor(duration % 60)
              .toString()
              .padStart(2, "0")}
          </span>
        )}
        {failed && (
          <AppButton size="sm" variant="secondary" onClick={refresh}>
            Refresh audio
          </AppButton>
        )}
      </div>
    </div>
  );
}
