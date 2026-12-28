import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const storage = vi.hoisted(() => new Map<string, unknown>());

vi.mock("idb-keyval", () => ({
  del: vi.fn(async (key: string) => {
    storage.delete(key);
  }),
  get: vi.fn(async (key: string) => storage.get(key)),
  set: vi.fn(async (key: string, value: unknown) => {
    storage.set(key, value);
  }),
}));

describe("user-scoped query persistence", () => {
  beforeEach(() => storage.clear());

  it("persists and restores selected successful reads per user", async () => {
    const { persistUserQueryCache, restoreUserQueryCache } =
      await import("./query-persistence");
    const source = new QueryClient();
    source.setQueryData(["tasks-week", "2026-07-06"], [{ id: "private-task" }]);
    source.setQueryData(["task-history", "archived"], {
      pages: [{ items: [{ id: "archived-task" }] }],
      pageParams: [undefined],
    });
    source.setQueryData(["unpersisted-secret"], { token: "never" });
    await persistUserQueryCache(source, "user-one");

    const restored = new QueryClient();
    await expect(restoreUserQueryCache(restored, "user-one")).resolves.toEqual(
      expect.any(Number),
    );
    expect(restored.getQueryData(["tasks-week", "2026-07-06"])).toEqual([
      { id: "private-task" },
    ]);
    expect(restored.getQueryData(["unpersisted-secret"])).toBeUndefined();
    expect(restored.getQueryData(["task-history", "archived"])).toEqual({
      pages: [{ items: [{ id: "archived-task" }] }],
      pageParams: [undefined],
    });
    await expect(
      restoreUserQueryCache(new QueryClient(), "user-two"),
    ).resolves.toBeNull();
  });

  it("purges legacy member records with application-level flags before hydration", async () => {
    const { restoreUserQueryCache } = await import("./query-persistence");
    const client = new QueryClient();
    const key = "rudo-query-cache-v4:user-one";
    storage.set(key, {
      version: 4,
      userId: "user-one",
      savedAt: Date.now(),
      state: {
        queries: [
          { queryKey: ["project-members", "p"], state: { data: [{ isAppAdmin: true }] } },
        ],
        mutations: [],
      },
    });
    await expect(restoreUserQueryCache(client, "user-one")).resolves.toBeNull();
    expect(storage.has(key)).toBe(false);
    expect(client.getQueryData(["project-members", "p"])).toBeUndefined();
  });

  it("discards projects and tasks from automatic memberships before hydration", async () => {
    const { restoreUserQueryCache } = await import("./query-persistence");
    const key = "rudo-query-cache-v4:user-one";
    storage.set(key, {
      version: 5,
      userId: "user-one",
      savedAt: Date.now(),
      state: {
        queries: [
          { queryKey: ["projects"], state: { data: [{ id: "p" }] } },
          { queryKey: ["task", "t"], state: { data: { projectId: "p" } } },
        ],
        mutations: [],
      },
    });
    const client = new QueryClient();
    await expect(restoreUserQueryCache(client, "user-one")).resolves.toBeNull();
    expect(storage.has(key)).toBe(false);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it("rejects expired cache entries", async () => {
    const { restoreUserQueryCache } = await import("./query-persistence");
    storage.set("rudo-query-cache-v4:user-one", {
      version: 6,
      userId: "user-one",
      savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
      state: { queries: [], mutations: [] },
    });

    await expect(
      restoreUserQueryCache(new QueryClient(), "user-one"),
    ).resolves.toBeNull();
    expect(storage.has("rudo-query-cache-v4:user-one")).toBe(false);
  });
});
