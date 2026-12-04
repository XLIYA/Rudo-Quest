"use client";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { useTaskMutation } from "@/features/tasks/task-hooks";
import { getMondayWeekStart } from "@/lib/utils/dates";
import { useOnline } from "@/hooks/use-online";
import { TaskDetailSheet } from "@/components/ui/task-detail-sheet";
import type { TaskDto } from "@/types/domain";
/** Purpose: Open a shared task after membership verification. Inputs: Task route identity. Output: Task detail dialog or unavailable state. Side effects: Queries the task API and performs versioned actions. */
export default function SharedTask() {
  const { taskId } = useParams<{ taskId: string }>(),
    router = useRouter(),
    online = useOnline();
  const query = useQuery({
    queryKey: queryKeys.task(taskId),
    queryFn: ({ signal }) => apiGet<TaskDto>(`/api/tasks/${taskId}`, signal),
  });
  const mutation = useTaskMutation(getMondayWeekStart(new Date()));
  const task = query.isError ? undefined : query.data;
  if (!task)
    return (
      <main className="p-5" role="status">
        {query.isError ? "Task unavailable" : "Loading task…"}
      </main>
    );
  return (
    <TaskDetailSheet
      key={task.id}
      open
      task={task}
      offline={!online}
      pending={mutation.isPending}
      onOpenChange={(open) => {
        if (!open)
          router.push(task.projectId ? `/projects/${task.projectId}` : "/weekly");
      }}
      onOpenRelatedTask={(child) => router.push(`/tasks/${child.id}`)}
      onAction={(task, action, body) => mutation.mutate({ task, action, body })}
      onArchive={(task) => mutation.mutate({ task, action: "archive" })}
      onSave={async (task, body) => {
        await mutation.mutateAsync({ task, action: "update", body });
      }}
    />
  );
}
