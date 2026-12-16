"use client";

import { Clock3 } from "lucide-react";
import { useId, useState } from "react";
import { AppButton } from "./app-button";
import { AppSelect } from "./app-select";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type AppTimePickerProps = {
  label: string;
  value: string | null;
  onValueChange: (value: string | null) => void;
  disabled?: boolean;
  allowEmpty?: boolean;
  emptyLabel?: string;
  defaultTime?: string;
};

function timeOptions(length: number) {
  return Array.from({ length }, (_, index) => {
    const value = String(index).padStart(2, "0");
    return { value, label: value };
  });
}
const hours = timeOptions(24);
const minutes = timeOptions(60);

/**
 * Purpose: Pick a local wall-clock time at minute precision using the shared selects.
 * Inputs: SQL time, label, optional reset value and change callback.
 * Output: A compact trigger and an on-demand 24-hour editor.
 * Side effects: Commits only on Set time or explicit reset. Dismissal discards edits.
 */
export function AppTimePicker({
  label,
  value,
  onValueChange,
  disabled,
  allowEmpty = false,
  emptyLabel = "No time",
  defaultTime = "00:00",
}: AppTimePickerProps) {
  const id = useId();
  const current = value?.slice(0, 5);
  const [draft, setDraft] = useState<string | null>(null);
  const [hour = "00", minute = "00"] = (draft ?? current ?? defaultTime).split(":");
  function commit(next: string | null) {
    if (!disabled) onValueChange(next);
    setDraft(null);
  }
  return (
    <div className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
      <span id={id}>{label}</span>
      <Popover
        open={!disabled && draft !== null}
        onOpenChange={(open) => setDraft(open ? current || defaultTime : null)}
      >
        <PopoverTrigger asChild>
          <AppButton
            variant="plain"
            aria-labelledby={id}
            aria-describedby={id + "-value"}
            disabled={disabled}
            className="neo-input flex min-h-11 w-full items-center justify-between gap-2 bg-surface px-3 hover:border-brand disabled:opacity-60"
          >
            <span id={id + "-value"} dir="ltr" className="truncate tabular-nums">
              {current || (allowEmpty ? emptyLabel : defaultTime)}
            </span>
            <Clock3 className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
          </AppButton>
        </PopoverTrigger>
        <PopoverContent align="start" aria-label={label} className="grid w-64 gap-3 p-3">
          <div className="grid grid-cols-2 gap-2" dir="ltr">
            <AppSelect
              label="Hour"
              value={hour}
              options={hours}
              onValueChange={(next) => setDraft(next + ":" + minute)}
            />
            <AppSelect
              label="Minute"
              value={minute}
              options={minutes}
              onValueChange={(next) => setDraft(hour + ":" + next)}
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            {allowEmpty && (
              <AppButton
                variant="ghost"
                size="sm"
                className="flex-1 px-1"
                onClick={() => commit(null)}
              >
                {emptyLabel}
              </AppButton>
            )}
            <AppButton size="sm" onClick={() => commit(hour + ":" + minute)}>
              Set time
            </AppButton>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
