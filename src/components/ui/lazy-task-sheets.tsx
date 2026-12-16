"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";

/** Purpose: Keep the current screen visible while loading a dialog. Inputs: None. Output: Compact loading status. Side effects: None. */
export function DialogLoading() {
  return (
    <div
      role="status"
      className="neo-tile fixed left-1/2 top-20 z-50 flex -translate-x-1/2 items-center gap-2 bg-surface px-4 py-2 text-sm"
    >
      <LoaderCircle aria-hidden className="size-4 text-brand motion-safe:animate-spin" />
      Opening…
    </div>
  );
}

/** Purpose: Load the task editor on demand. Inputs: Task detail props. Output: Editor or status. Side effects: Fetches the editor chunk. */
export const TaskDetailSheet = dynamic(
  () => import("./task-detail-sheet").then((module) => module.TaskDetailSheet),
  { loading: DialogLoading },
);
