import { expect, it, vi } from "vitest";
import { getDashboardAggregate } from "./dashboard-repository";
import { listDashboardTasks } from "./task-repository";

vi.mock("./task-repository", () => ({
  listDashboardTasks: vi.fn(),
  listCompletionCounts: async () => [],
}));
vi.mock("./project-repository", () => ({ listProjectSummaries: async () => [] }));

it("reads dashboard work once and counts overlapping deadlines only once", async () => {
  vi.useFakeTimers();
  try {
    const now = new Date("2026-12-17T10:00:00Z");
    vi.setSystemTime(now);
    const today = "2026-12-17";
    const late = "2026-12-17T09:00:00Z";
    const rows = [
      { id: "old", scheduledDate: "2026-11-10", deadlineAt: late, status: "TODO" },
      { id: "both", scheduledDate: today, deadlineAt: late, status: "IN_PROGRESS" },
      { id: "done", scheduledDate: today, deadlineAt: late, status: "DONE" },
      {
        id: "current",
        scheduledDate: today,
        deadlineAt: now.toISOString(),
        status: "TODO",
      },
      { id: "later", scheduledDate: "2026-12-18", deadlineAt: null, status: "TODO" },
    ];
    vi.mocked(listDashboardTasks).mockResolvedValueOnce(
      rows as Awaited<ReturnType<typeof listDashboardTasks>>,
    );
    const range = { userId: "viewer", from: "2026-12-14", to: "2026-12-20" };
    const data = await getDashboardAggregate({ ...range, profileTimeZone: "UTC" });
    expect(listDashboardTasks).toHaveBeenCalledExactlyOnceWith({
      ...range,
      includeOverdueBefore: now,
    });
    expect(data.today.overdue.map((t) => t.id)).toEqual(["old", "both"]);
    expect(data.today.tasks.map((t) => t.id)).toEqual(["current"]);
    expect(data.weeklyProgress).toMatchObject({ total: 4, completed: 1, percent: 25 });
    expect(data.weeklyProgress.days[3]).toMatchObject({
      date: today,
      total: 3,
      completed: 1,
    });
  } finally {
    vi.useRealTimers();
  }
});
