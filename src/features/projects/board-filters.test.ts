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
