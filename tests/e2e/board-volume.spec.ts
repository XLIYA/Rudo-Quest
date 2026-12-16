import { Pool } from "pg";
import { expect, test } from "./fixtures";
import type { TaskDto } from "../../src/types/domain";

test("100 tasks stay consistent across board, history, reports and viewports", async ({
  page,
  baseURL,
}, info) => {
  const dsn = process.env.DATABASE_URL,
    email = process.env.SEED_ADMIN_EMAIL,
    password = process.env.SEED_ADMIN_PASSWORD;
  test.skip(
    info.project.name !== "chromium" ||
      !email ||
      !password ||
      ![dsn, baseURL, process.env.NEXT_PUBLIC_SUPABASE_URL].every(
        (s) => s && ["127.0.0.1", "localhost"].includes(new URL(s).hostname),
      ),
    "Runs against local fixtures only",
  );
  test.setTimeout(300000);
  const db = new Pool({ connectionString: dsn }),
    headers = { origin: new URL(baseURL!).origin };
  const api = page.request;
  const signin = await api.post("/api/auth/signin", {
    headers,
    data: { email, password },
  });
  expect(signin.status()).toBe(200);
  const project = await api.post("/api/projects", {
    headers,
    data: {
      title: "Volume " + crypto.randomUUID(),
      iconKey: "Rocket",
      colorKey: "orange",
      timeZone: "UTC",
    },
  });
  expect(project.status()).toBe(201);
  const projectId = (await project.json()).data.id;
  const tasks: TaskDto[] = [];
  try {
    const owner = (
      await db.query("select owner_id from projects where id=$1", [projectId])
    ).rows[0].owner_id;
    for (let start = 0; start < 100; start += 4) {
      tasks.push(
        ...(await Promise.all(
          Array.from({ length: 4 }, async (_, offset) => {
            const i = start + offset;
            const data = {
              projectId,
              title:
                "QA-" +
                String(i).padStart(3, "0") +
                " " +
                (i % 2
                  ? "بررسی اتصال API و جستجوی پروژه "
                  : "Integration " + "X".repeat(90)),
              taskType: i % 3 === 0 ? "BUG" : "TASK",
              priority: ["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"][i % 5],
              difficulty: (i % 5) + 1,
              scheduledDate: "2026-01-01",
              scheduledTimeZone: "UTC",
              assigneeId: i % 2 ? owner : null,
              deadlineAt: i % 3 ? null : "2025-01-01T10:00:00Z",
            };
            const res = await api.post("/api/tasks", { headers, data });
            expect(res.status()).toBe(201);
            return (await res.json()).data as TaskDto;
          }),
        )),
      );
    }
    // Set historical timestamps without altering the host clock or waiting a week.
    await db.query(
      `update tasks t set status=case when i<=20 then 'TODO' when i<=40 then 'IN_PROGRESS' when i<=60 then 'PENDING_REVIEW' when i<=90 then 'DONE' else 'TODO' end, completed_at=case when i between 61 and 90 then now()-(i-61)*interval '12 hours' end,archived_at=case when i>90 then now() end,version=t.version+1 from unnest($1::uuid[]) with ordinality as x(id,i) where t.id=x.id and t.project_id=$2`,
      [tasks.map((t) => t.id), projectId],
    );
    const summary = await db.query(
      "select count(*)::int as all_count,count(*) filter(where archived_at is not null)::int as archived,count(*) filter(where status='DONE')::int as done from tasks where project_id=$1",
      [projectId],
    );
    expect(summary.rows[0]).toEqual({ all_count: 100, archived: 10, done: 30 });
    const board = await api.get(
      "/api/tasks/week?weekStart=2026-12-14&projectId=" + projectId,
    );
    expect(board.status()).toBe(200);
    const rows: TaskDto[] = (await board.json()).data;
    expect(new Set(rows.map((t) => t.id)).size).toBe(90);
    const report = await api.get("/api/dashboard/executive?projectId=" + projectId);
    expect(report.status()).toBe(200);
    const stats = (await report.json()).data.workload as {
      total: number;
      secondary?: boolean;
    }[];
    expect(stats.reduce((sum, r) => sum + (r.secondary ? 0 : r.total), 0)).toBe(90);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("response", (r) => {
      if (r.status() >= 500) errors.push(new URL(r.url()).pathname);
    });
    for (const width of [1920, 1280, 390, 360]) {
      await page.setViewportSize({ width, height: width > 500 ? 991 : 844 });
      const before = Date.now();
      await page.goto("/projects/" + projectId);
      const cards = page.locator("article[draggable]");
      await expect(cards).toHaveCount(74, { timeout: 25000 });
      const ready = Date.now() - before;
      await expect(
        page.getByRole("button", { name: "Completed tasks · 16" }),
      ).toBeVisible();
      const history = page.locator('button[aria-label^="Open completed task"]');
      await expect(history).toHaveCount(16);
      expect(await history.first().getAttribute("aria-label")).toContain("QA-074");
      const overflow = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "main,article[draggable],main section,button[aria-label^='Open completed task']",
          ),
        ]
          .filter((e) => e.clientWidth > 0 && e.scrollWidth - e.clientWidth > 2)
          .map((e) => [
            e.tagName,
            e.className.slice(0, 55),
            e.scrollWidth - e.clientWidth,
          ]),
      );
      console.log("Board QA", width, ready, "ms", overflow.slice(0, 4));
      expect(overflow).toEqual([]);
      await page.screenshot({ path: info.outputPath("board-" + width + ".png") });
      await page.getByRole("button", { name: "Add reward", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Create task reward" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("checkbox").first()).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await page.getByRole("button", { name: "List", exact: true }).click();
      await expect(page.locator('button[aria-label^="Open task QA-"]')).toHaveCount(90);
      await page.getByRole("button", { name: "Graph", exact: true }).click();
      await expect(page.getByLabel("Task relationship graph")).toBeVisible();
      await page.getByRole("button", { name: "Archived", exact: true }).click();
      await expect(page.locator('button[aria-label^="Open archived task"]')).toHaveCount(
        10,
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    await db.query("delete from projects where id=$1", [projectId]);
    await db.end();
  }
});
