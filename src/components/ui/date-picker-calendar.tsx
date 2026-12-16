"use client";

import { format } from "date-fns";
import { useDayPicker } from "react-day-picker";
import { AppSelect } from "./app-select";
import { Calendar } from "./calendar";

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

/** Purpose: Load the calendar grid and its month controls on demand.
 * Inputs: Current date and selection callback. Output: A single-date calendar.
 * Side effects: Emits selected calendar dates to the owning picker.
 */
export function DatePickerCalendar({
  selected,
  onSelect,
}: {
  selected?: Date;
  onSelect: (date: Date | undefined) => void;
}) {
  return (
    <Calendar
      mode="single"
      selected={selected}
      defaultMonth={selected}
      components={{ CaptionLabel: CalendarCaption }}
      className="[--cell-size:min(2.5rem,calc((100vw-4rem)/7))]"
      startMonth={new Date(1900, 0)}
      endMonth={new Date(2100, 11)}
      onSelect={onSelect}
    />
  );
}
