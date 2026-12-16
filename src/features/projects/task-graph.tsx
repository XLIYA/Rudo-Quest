"use client";
import { Fragment, useMemo, useRef, useState } from "react";
import { AppButton } from "@/components/ui/app-button";
import { taskPriorities, type TaskDto } from "@/types/domain";
const colors = {
  TODO: "var(--text-tertiary)",
  IN_PROGRESS: "var(--brand)",
  PENDING_REVIEW: "var(--warning)",
  COMPLETE: "var(--info)",
  DONE: "var(--success)",
};
/** Purpose: Explore task relationships through their project and assignees. Inputs: Filtered project tasks and details handler. Output: Pannable, zoomable graph. Side effects: Captures pointer gestures. */
export function TaskGraph({
  tasks,
  onOpen,
}: {
  tasks: TaskDto[];
  onOpen: (task: TaskDto) => void;
}) {
  const [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const graph = useMemo(() => {
    const groups = new Map<string, TaskDto[]>();
    for (const task of tasks) {
      for (const id of task.assignees?.length
        ? task.assignees.map((a) => a.id)
        : [task.assignee?.id ?? "unassigned"]) {
        const group = groups.get(id) ?? [];
        group.push(task);
        groups.set(id, group);
      }
    }
    let y = 40;
    return [...groups.entries()].map(([id, rows]) => {
      const start = y;
      y += rows.length * 48 + 24;
      return {
        id,
        name:
          rows[0]?.assignees?.find((a) => a.id === id)?.displayName ??
          rows[0]?.assignee?.displayName ??
          "Unassigned",
        center: start + (rows.length - 1) * 24,
        rows: rows.map((task, i) => ({ task, y: start + i * 48 })),
      };
    });
  }, [tasks]);
  const height = Math.max(300, (graph.at(-1)?.rows.at(-1)?.y ?? 0) + 40);
  if (!tasks.length) return <p className="p-4">No tasks match the filters.</p>;
  return (
    <section
      aria-label="Task relationship graph"
      className="relative min-w-0 overflow-hidden rounded-lg border border-border bg-surface-muted"
    >
      <div className="absolute right-2 top-2 z-10 flex gap-1">
        {[
          ["−", 0.8],
          ["+", 1.25],
        ].map(([label, factor]) => (
          <AppButton
            key={label}
            size="sm"
            aria-label={factor === 0.8 ? "Zoom out" : "Zoom in"}
            onClick={() =>
              setZoom((z) => Math.max(0.25, Math.min(4, z * Number(factor))))
            }
          >
            {label}
          </AppButton>
        ))}
        <AppButton
          size="sm"
          variant="secondary"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
        >
          Reset
        </AppButton>
      </div>
      <svg
        role="group"
        aria-label="Project, assignees and tasks"
        viewBox="0 0 640 360"
        className="h-96 w-full touch-none"
        onPointerDown={(e) => {
          if ((e.target as Element).closest("[role=button]")) return;
          drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const scale = e.currentTarget.getScreenCTM()?.a ?? 1;
            setPan({
              x: drag.current.px + (e.clientX - drag.current.x) / scale,
              y: drag.current.py + (e.clientY - drag.current.y) / scale,
            });
          }
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
          <circle cx="36" cy="160" r="13" fill="var(--brand)" />
          <text x="10" y="188" fill="currentColor" fontSize="12">
            Project
          </text>
          {graph.map((g) => (
            <g key={g.id}>
              <path d={`M50 160 L180 ${g.center}`} stroke="var(--border-strong)" />
              <circle cx="180" cy={g.center} r="9" fill="var(--text-secondary)" />
              <text x="160" y={g.center + 22} fontSize="12" fill="currentColor">
                {g.name.slice(0, 20)}
              </text>
              {g.rows.map(({ task, y }) => (
                <Fragment key={task.id}>
                  <path d={`M190 ${g.center} L348 ${y}`} stroke="var(--border-strong)" />
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`Open ${task.title}`}
                    className="cursor-pointer"
                    onFocus={(e) => {
                      if (e.currentTarget.matches(":focus-visible"))
                        setPan({ x: 0, y: 160 - y * zoom });
                    }}
                    onClick={() => onOpen(task)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpen(task);
                      }
                    }}
                  >
                    <title>
                      {task.title} · {task.status} · {task.priority}
                    </title>
                    <rect x="342" y={y - 17} width="274" height="34" fill="transparent" />
                    <circle
                      cx="358"
                      cy={y}
                      r={7 + taskPriorities.indexOf(task.priority) * 2}
                      fill={colors[task.status]}
                    />
                    <text x="380" y={y + 4} fill="currentColor" fontSize="13">
                      {task.title.slice(0, 32)}
                    </text>
                  </g>
                </Fragment>
              ))}
            </g>
          ))}
        </g>
      </svg>
      {height > 360 && (
        <div className="flex justify-end gap-2 p-2">
          <AppButton
            size="sm"
            variant="ghost"
            onClick={() => setPan((p) => ({ ...p, y: p.y + 180 }))}
          >
            Pan up
          </AppButton>
          <AppButton
            size="sm"
            variant="ghost"
            onClick={() => setPan((p) => ({ ...p, y: p.y - 180 }))}
          >
            Pan down
          </AppButton>
        </div>
      )}
    </section>
  );
}
