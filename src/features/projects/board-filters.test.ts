import { splitCompletions } from "./board-filters";
import { describe, it, expect } from "vitest";
import { filterBoard, initialBoardFilters, overdue } from "./board-filters";
import type { TaskDto } from "@/types/domain";
const base = {
  id: "a",
  createdAt: "2026-01-01",
  status: "TODO",
  title: "A",
  priority: "HIGH",
  createdBy: { id: "u" },
  position: 2,
  scheduledDate: "2000-01-01",
} as TaskDto;
describe("project board", () => {
  it("requires a strictly past explicit deadline and unfinished status", () => {
    const deadlineAt = "2026-01-01T04:30:00+03:30",
      now = Date.parse(deadlineAt);
    expect(overdue(base, now)).toBe(false);
    expect(overdue({ ...base, deadlineAt }, now)).toBe(false);
    expect(overdue({ ...base, deadlineAt }, now + 1)).toBe(true);
    expect(overdue({ ...base, deadlineAt, status: "DONE" }, now + 1)).toBe(false);
  });
  it("combines predicates and preserves manual order after reset", () => {
    const second = {
      ...base,
      id: "b",
      title: "B",
      priority: "LOW" as const,
      position: 1,
    };
    const tasks = [base, second];
    expect(
      filterBoard(
        tasks,
        { ...initialBoardFilters, priority: "HIGH", creator: "u", deadline: "none" },
        0,
      ),
    ).toEqual([base]);
    expect(filterBoard(tasks, initialBoardFilters, 0)).toEqual([second, base]);
    expect(filterBoard(tasks, { ...initialBoardFilters, sort: "title" }, 0)).toEqual([
      base,
      second,
    ]);
  });
});

it("retains a completion for seven full days, then sorts history by completion time", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const done = (id: string, age: number) => ({
    ...base,
    id,
    status: "DONE" as const,
    completedAt: new Date(now - age).toISOString(),
  });
  const week = 604800000;
  const recent = done("recent", week - 1),
    older = done("older", week + 5000),
    cutoff = done("cutoff", week);
  expect(
    splitCompletions(
      [
        older,
        recent,
        base,
        cutoff,
        { ...older, archivedAt: new Date(now).toISOString() },
      ],
      now,
    ),
  ).toEqual({ board: [recent, base], history: [cutoff, older] });
});
