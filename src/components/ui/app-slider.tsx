"use client";

import * as Slider from "@radix-ui/react-slider";
import { cn } from "@/lib/utils/cn";

/** Purpose: Provide a touch and keyboard accessible scalar control.
 * Inputs: Current value, limit, increment, label, value description and change handler.
 * Output: Single-thumb themed slider. Side effects: Emits selected values.
 */
export function AppSlider({
  label,
  value,
  max,
  step,
  valueText,
  onChange,
  className,
}: {
  label: string;
  value: number;
  max: number;
  step: number;
  valueText?: string;
  onChange: (value: number) => void;
  className?: string;
}) {
  return (
    <Slider.Root
      min={0}
      max={max || 1}
      disabled={!max}
      step={step}
      value={[Math.min(max, value)]}
      onValueChange={([next]) => {
        if (next !== undefined) onChange(next);
      }}
      className={cn(
        "relative flex h-11 min-w-0 touch-none select-none items-center cursor-pointer data-[disabled]:cursor-default",
        className,
      )}
    >
      <Slider.Track className="relative h-2 flex-1 overflow-hidden rounded-full bg-border-strong">
        <Slider.Range className="absolute h-full rounded-full bg-brand" />
      </Slider.Track>
      <Slider.Thumb
        aria-label={label}
        aria-valuetext={valueText}
        className="block size-4 rounded-full border-2 border-brand-hover bg-surface-elevated shadow-[0_2px_0_var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand data-[disabled]:opacity-0"
      />
    </Slider.Root>
  );
}
