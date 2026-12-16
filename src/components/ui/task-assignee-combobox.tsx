"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import type { ProfileSummary } from "@/types/domain";
import { X } from "lucide-react";
import { AppIconButton } from "./app-icon-button";
import { AppButton } from "./app-button";
import { AppCombobox } from "./app-combobox";

export type TaskAssigneeComboboxProps = {
  selected?: ProfileSummary[];
  onSelectMany?: (members: ProfileSummary[]) => void;
  value: string | null;
  currentAssignee: ProfileSummary | null;
  projectId: string | null;
  onChange: (value: string | null, profile?: ProfileSummary) => void;
  disabled: boolean;
};

/**
 * Purpose: Search, select, or clear one active member for a project task.
 * Inputs: Controlled assignee, current profile, project scope, and disabled state.
 * Output: Debounced accessible member combobox or personal-task guidance.
 * Side effects: Fetches project-member suggestions and invokes controlled changes.
 */
export function TaskAssigneeCombobox({
  value,
  currentAssignee,
  selected,
  onSelectMany,
  projectId,
  onChange,
  disabled,
}: TaskAssigneeComboboxProps) {
  const [search, setSearch] = useState(
    currentAssignee ? `${currentAssignee.displayName} (@${currentAssignee.handle})` : "",
  );
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);
  const suggestions = useQuery({
    queryKey: ["user-suggestions", debouncedSearch, projectId],
    queryFn: ({ signal }) =>
      apiGet<ProfileSummary[]>(
        `/api/users/suggest?q=${encodeURIComponent(debouncedSearch)}&memberProjectId=${projectId}`,
        signal,
      ),
    enabled: !disabled && Boolean(projectId) && debouncedSearch.trim().length >= 2,
  });
  const options =
    suggestions.data
      ?.filter((p) => !selected?.some((a) => a.id === p.id))
      .map((profile) => ({
        value: profile.id,
        label: `${profile.displayName} (@${profile.handle})`,
      })) ?? [];

  if (!projectId) {
    return (
      <p className="text-xs text-text-tertiary">Personal tasks stay assigned to you.</p>
    );
  }
  return (
    <div className="grid gap-2">
      {selected && selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((p) => (
            <span
              key={p.id}
              className="neo-tile inline-flex max-w-full items-center gap-1 ps-2 text-sm"
            >
              <bdi className="truncate">{p.displayName}</bdi>
              <AppIconButton
                label={"Remove " + p.displayName}
                className="size-8 min-h-8 border-0 shadow-none"
                disabled={disabled}
                onClick={() => onSelectMany?.(selected.filter((a) => a.id !== p.id))}
              >
                <X className="size-4" />
              </AppIconButton>
            </span>
          ))}
        </div>
      )}
      <AppCombobox
        label="Assignee"
        value={search}
        onChange={(next) => {
          setSearch(next);
          if (!selected) onChange(null);
        }}
        onOptionSelect={(option) => {
          const profile = suggestions.data?.find(
            (candidate) => candidate.id === option.value,
          );
          if (selected && profile) {
            onSelectMany?.([...selected, profile]);
            setSearch("");
            return;
          }
          setSearch(option.label);
          onChange(option.value, profile);
        }}
        options={options}
        placeholder="Search project members"
        disabled={disabled}
      />
      {selected?.length ? (
        <span className="text-xs text-text-tertiary">Search to add another member.</span>
      ) : value ? (
        <AppButton
          variant="secondary"
          size="sm"
          className="justify-start"
          onClick={() => {
            setSearch("");
            onChange(null);
          }}
          disabled={disabled}
        >
          Clear assignee
        </AppButton>
      ) : (
        <span className="text-xs text-text-tertiary">
          Leave unassigned or choose an active project member.
        </span>
      )}
    </div>
  );
}
