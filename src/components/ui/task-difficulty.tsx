"use client";

import { useId } from "react";
import { cn } from "@/lib/utils/cn";

const labels = ["Easy", "Light", "Moderate", "Hard", "Very hard"];

/**
 * Purpose: Show task effort without relying on color alone.
 * Inputs: Difficulty from one through five.
 * Output: Five bars and an accessible numeric label.
 * Side effects: None.
 */
export function TaskDifficulty({ value }: { value: number }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-text-secondary"
      aria-label={`Difficulty ${value} of 5: ${labels[value - 1]}`}
      title={labels[value - 1]}
    >
      <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
        {labels.map((label, index) => (
          <span
            key={label}
            className={cn("w-1 rounded-sm", index < value ? "bg-brand" : "bg-border")}
            style={{ height: `${40 + index * 15}%` }}
          />
        ))}
      </span>
      <span aria-hidden="true" className="font-mono text-[10px]">
        {value}/5
      </span>
    </span>
  );
}

/**
 * Purpose: Choose a task difficulty using native, keyboard accessible radio buttons.
 * Inputs: Controlled value, change callback and disabled state.
 * Output: A compact five-step fieldset.
 * Side effects: Invokes the change callback.
 */
export function TaskDifficultyPicker({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-2">
      <legend className="mb-2 text-sm font-medium">
        Difficulty{" "}
        <span className="font-normal text-text-secondary">· {labels[value - 1]}</span>
      </legend>
      <div
        dir="ltr"
        className="grid grid-cols-[repeat(5,minmax(0,2.75rem))] gap-1.5 pb-1"
      >
        {labels.map((label, index) => (
          <label
            key={label}
            className={cn(
              "relative flex aspect-square w-full cursor-pointer items-center justify-center rounded-md border-2 text-sm font-bold shadow-[0_3px_0_var(--ink)] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand",
              value === index + 1
                ? "border-brand-hover bg-brand text-quest-contrast"
                : "border-border-strong bg-surface text-text-secondary hover:border-brand",
              disabled && "cursor-default opacity-60",
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === index + 1}
              onChange={() => onChange(index + 1)}
              aria-label={`${index + 1} — ${label}`}
            />
            {index + 1}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
