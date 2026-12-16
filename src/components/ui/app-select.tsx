"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useId } from "react";

export type AppSelectOption = { value: string; label: string };
export type AppSelectProps = {
  label: string;
  name?: string;
  className?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: AppSelectOption[];
  disabled?: boolean;
  placeholder?: string;
  hideLabel?: boolean;
};

/**
 * Purpose: Render a local select wrapper over Radix Select.
 * Inputs: Label, controlled value, change handler, and options.
 * Output: Accessible select control.
 * Side effects: None.
 */
export function AppSelect({
  label,
  name,
  className,
  value,
  onValueChange,
  options,
  disabled,
  placeholder,
  hideLabel,
}: AppSelectProps) {
  const labelId = useId();
  const emptyOptionValue = `empty-${labelId}`;
  const hasEmptyOption = options.some((option) => option.value === "");
  return (
    <div
      className={cn("grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium", className)}
    >
      <span id={labelId} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </span>
      <Select.Root
        name={name}
        value={value || (hasEmptyOption ? emptyOptionValue : "")}
        onValueChange={(next) => {
          // A native form select may emit an empty value while asynchronous options mount.
          // Explicit empty options use the sentinel, so this is never a user selection.
          if (next !== "") onValueChange(next === emptyOptionValue ? "" : next);
        }}
        disabled={disabled}
      >
        <Select.Trigger
          aria-labelledby={labelId}
          className="neo-input inline-flex min-h-11 min-w-0 w-full [&>span:first-child]:truncate [&>span:last-child]:shrink-0 disabled:opacity-60 items-center justify-between gap-3 rounded-md border border-border bg-surface px-3 text-sm outline-none transition-[border-color,box-shadow] duration-150 hover:border-border-strong focus:border-quest focus:shadow-[0_0_0_3px_var(--quest-soft)]"
        >
          {value || hasEmptyOption ? (
            <Select.Value />
          ) : (
            <span className="text-text-tertiary">{placeholder ?? "Select..."}</span>
          )}
          <Select.Icon>
            <ChevronDown className="size-4" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className="z-[70] max-w-[calc(100vw-1.5rem)] max-h-[min(18rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-border bg-surface p-1 shadow-[var(--shadow-raised)]"
          >
            <Select.Viewport className="max-h-64 overflow-y-auto">
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value || emptyOptionValue}
                  className="flex min-h-10 [overflow-wrap:anywhere] cursor-pointer items-center gap-2 rounded-md px-2 text-sm outline-none data-[highlighted]:bg-quest-soft data-[highlighted]:text-quest"
                >
                  <Select.ItemIndicator>
                    <Check className="size-4" />
                  </Select.ItemIndicator>
                  <Select.ItemText>
                    <bdi dir="auto">{option.label}</bdi>
                  </Select.ItemText>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
