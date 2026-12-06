"use client";
import { AppSelect, type AppSelectOption } from "@/components/ui/app-select";
import { AppDatePicker } from "@/components/ui/app-date-picker";
import { activityEventTypes } from "@/types/domain";
export const emptyActivityFilters = { actorId: "", eventType: "", from: "", to: "" };
type Filters = typeof emptyActivityFilters;
/** Purpose: Encode local calendar days consistently across activity feeds.
 * Inputs: Selected criteria. Output: Search parameters. Side effects: None.
 */
export function activityParams(filters: Filters & { projectId?: string }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value)
      params.set(
        key,
        key === "from" || key === "to"
          ? new Date(
              value + (key === "from" ? "T00:00:00" : "T23:59:59.999"),
            ).toISOString()
          : value,
      );
  }
  return params.toString();
}
/** Purpose: Share the project member, event and date controls.
 * Inputs: Controlled filters, choices and setter. Output: Responsive fields. Side effects: Calls onChange.
 */
export function ActivityFilters({
  value,
  members,
  onChange,
}: {
  value: Filters;
  members: AppSelectOption[];
  onChange: (filters: Filters) => void;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <AppSelect
        label="Member"
        value={value.actorId}
        options={[{ value: "", label: "All members" }, ...members]}
        onValueChange={(actorId) => onChange({ ...value, actorId })}
      />
      <AppSelect
        label="Activity type"
        value={value.eventType}
        options={[
          { value: "", label: "All activity" },
          ...activityEventTypes.map((type) => ({
            value: type,
            label: type
              .replaceAll("_", " ")
              .toLowerCase()
              .replace(/^./, (c) => c.toUpperCase()),
          })),
        ]}
        onValueChange={(eventType) => onChange({ ...value, eventType })}
      />
      <AppDatePicker
        label="From"
        value={value.from}
        onValueChange={(from) => onChange({ ...value, from })}
      />
      <AppDatePicker
        label="To"
        value={value.to}
        onValueChange={(to) => onChange({ ...value, to })}
      />
    </div>
  );
}
