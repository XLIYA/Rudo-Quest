"use client";

import { AppTimePicker } from "@/components/ui/app-time-picker";
import { AppTimeZoneInput } from "@/components/ui/app-time-zone-input";
import type { ProfileDto } from "@/types/domain";
import { defaultReminderTime } from "@/lib/reminder-time";

type Schedule = Pick<
  ProfileDto,
  "quietHoursStart" | "quietHoursEnd" | "dailyReminderTime" | "timeZone"
>;

/**
 * Purpose: Share the account schedule editor across settings and profile.
 * Inputs: Controlled schedule, edit handler and device or save lock.
 * Output: Timezone, reminder and quiet-hour controls.
 * Side effects: Updates the local draft without sending requests.
 */
export function ScheduleFields({
  value,
  onChange,
  disabled,
}: {
  value: Schedule;
  onChange: (changes: Partial<Schedule>) => void;
  disabled: boolean;
}) {
  return (
    <>
      <AppTimeZoneInput
        value={value.timeZone}
        onValueChange={(timeZone) => onChange({ timeZone })}
        disabled={disabled}
      />
      <AppTimePicker
        label="Daily reminder time"
        value={value.dailyReminderTime}
        onValueChange={(dailyReminderTime) => onChange({ dailyReminderTime })}
        disabled={disabled}
        allowEmpty
        emptyLabel={`Default (${defaultReminderTime})`}
        defaultTime={defaultReminderTime}
      />
      <AppTimePicker
        label="Quiet hours start"
        value={value.quietHoursStart}
        onValueChange={(quietHoursStart) => {
          if (quietHoursStart) onChange({ quietHoursStart });
        }}
        disabled={disabled}
      />
      <AppTimePicker
        label="Quiet hours end"
        value={value.quietHoursEnd}
        onValueChange={(quietHoursEnd) => {
          if (quietHoursEnd) onChange({ quietHoursEnd });
        }}
        disabled={disabled}
      />
    </>
  );
}
