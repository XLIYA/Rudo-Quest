"use client";

import { useState } from "react";
import { isValidTimeZone } from "@/lib/utils/dates";
import { AppCombobox } from "./app-combobox";

export type AppTimeZoneInputProps = {
  label?: string;
  value: string;
  onValueChange: (timeZone: string) => void;
  disabled?: boolean;
};

let zones: string[] | undefined;
function supportedZones() {
  zones ??= Array.from(new Set(["UTC", ...(Intl.supportedValuesOf?.("timeZone") ?? [])]));
  return zones;
}

/**
 * Purpose: Search the device's IANA zones without rendering hundreds of hidden options.
 * Inputs: Current zone, change callback and optional label and lock.
 * Output: Searchable application combobox with a validated selection.
 * Side effects: Enumerates supported zones only on focus and commits a chosen zone.
 */
export function AppTimeZoneInput({
  label = "Timezone",
  value,
  onValueChange,
  disabled,
}: AppTimeZoneInputProps) {
  const [query, setQuery] = useState<string | null>(null);
  const search = query?.trim().toLowerCase().replaceAll(" ", "_");
  const matches =
    query === null
      ? []
      : supportedZones().filter((zone) => !search || zone.toLowerCase().includes(search));
  // Older WebKit builds accept IANA zones but cannot enumerate them.
  if (query && !matches.length && isValidTimeZone(query.trim()))
    matches.push(query.trim());
  return (
    <AppCombobox
      label={label}
      value={query ?? value}
      placeholder={value}
      disabled={disabled}
      onFocus={() => setQuery("")}
      onDismiss={() => setQuery(null)}
      onChange={setQuery}
      options={matches.map((zone) => ({ label: zone, value: zone }))}
      onOptionSelect={(option) => {
        setQuery(null);
        onValueChange(option.value);
      }}
      emptyMessage={query ? "No matching time zone" : undefined}
    />
  );
}
