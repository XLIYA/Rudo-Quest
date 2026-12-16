"use client";

import { useRef, useState } from "react";
import { format, isValid, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
import { AppIconButton } from "./app-icon-button";
import { AppInput, type AppInputProps } from "./app-input";
import { Calendar } from "./calendar";
import { useDayPicker } from "react-day-picker";
import { AppSelect } from "./app-select";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const months = Array.from({ length: 12 }, (_, i) => ({
  label: format(new Date(2000, i, 1), "MMM"),
  value: String(i),
}));
const years = Array.from({ length: 201 }, (_, i) => ({
  label: String(1900 + i),
  value: String(1900 + i),
}));

function CalendarCaption({ id, children }: React.HTMLAttributes<HTMLSpanElement>) {
  const { months: visibleMonths, goToMonth } = useDayPicker();
  const current = visibleMonths[0]?.date;
  if (!current) return <span id={id}>{children}</span>;
  const month = current.getMonth();
  const year = current.getFullYear();
  return (
    <div className="relative grid w-full grid-cols-2 gap-1">
      <span id={id} className="sr-only" aria-live="polite">
        {children}
      </span>
      <AppSelect
        label="Month"
        hideLabel
        className="[&>button]:gap-1 [&>button]:px-2"
        options={months}
        value={String(month)}
        onValueChange={(value) => goToMonth(new Date(year, Number(value), 1))}
      />
      <AppSelect
        label="Year"
        hideLabel
        className="[&>button]:gap-1 [&>button]:px-2"
        options={years}
        value={String(year)}
        onValueChange={(value) => goToMonth(new Date(Number(value), month, 1))}
      />
    </div>
  );
}

type Props = Omit<AppInputProps, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/**
 * Purpose: Combine editable ISO dates with the shadcn calendar and popover.
 * Inputs: Controlled date, change callback, and labeled input props.
 * Output: Date picker usable by typing or keyboard calendar navigation.
 * Side effects: Emits complete valid dates only; invalid drafts block submission.
 */
export function AppDatePicker({
  value,
  onValueChange,
  label,
  disabled,
  ...props
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);
  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(value);
  }
  const selected = value && isValid(parseISO(value)) ? parseISO(value) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <AppInput
        {...props}
        ref={input}
        label={label}
        disabled={disabled}
        type="text"
        className="text-base md:text-sm"
        dir="ltr"
        placeholder="YYYY-MM-DD"
        pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}"
        value={draft}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setDraft(next);
          const date = parseISO(next);
          const valid =
            /^\d{4}-\d{2}-\d{2}$/.test(next) &&
            isValid(date) &&
            format(date, "yyyy-MM-dd") === next;
          event.currentTarget.setCustomValidity(
            next && !valid ? "Enter a valid date (YYYY-MM-DD)." : "",
          );
          if (!next || valid) onValueChange(next);
        }}
        endAdornment={
          <PopoverTrigger asChild>
            <AppIconButton
              disabled={disabled}
              label={`Open ${label ?? props["aria-label"] ?? "date"} calendar`}
              className="border-0 bg-transparent shadow-none hover:text-brand"
            >
              <CalendarDays className="size-4" aria-hidden="true" />
            </AppIconButton>
          </PopoverTrigger>
        }
      />
      <PopoverContent align="end">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          components={{ CaptionLabel: CalendarCaption }}
          className="[--cell-size:min(2.5rem,calc((100vw-4rem)/7))]"
          startMonth={new Date(1900, 0)}
          endMonth={new Date(2100, 11)}
          onSelect={(date) => {
            if (!date) return;
            const next = format(date, "yyyy-MM-dd");
            input.current?.setCustomValidity("");
            setDraft(next);
            onValueChange(next);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
