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
  const projectTitle = "Volume " + crypto.randomUUID();
  const project = await api.post("/api/projects", {
    headers,
    data: {
      title: projectTitle,
      iconKey: "Rocket",
      colorKey: "orange",
      timeZone: "UTC",
    },
  });
  expect(project.status()).toBe(201);
  const projectId = (await project.json()).data.id;
  const tasks: TaskDto[] = [];
  const dashboardProjects = Array.from({ length: 24 }, () => crypto.randomUUID());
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
      `update tasks t set status=case when i<=20 then 'TODO' when i<=40 then 'IN_PROGRESS' when i<=60 then 'PENDING_REVIEW' when i<=74 then 'COMPLETE' when i<=90 then 'DONE' else 'TODO' end, completed_at=case when i between 75 and 90 then now()-(i-75)*interval '12 hours' end,archived_at=case when i>90 then now() end,version=t.version+1 from unnest($1::uuid[]) with ordinality as x(id,i) where t.id=x.id and t.project_id=$2`,
      [tasks.map((t) => t.id), projectId],
    );
    const summary = await db.query(
      "select count(*)::int as all_count,count(*) filter(where archived_at is not null)::int as archived,count(*) filter(where status='DONE')::int as done, count(*) filter(where status='COMPLETE' and completed_at is null)::int as awaiting_final from tasks where project_id=$1",
      [projectId],
    );
    expect(summary.rows[0]).toEqual({
      all_count: 100,
      archived: 10,
      done: 16,
      awaiting_final: 14,
    });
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
      review: number;
      finalApproval: number;
      completed: number;
      secondary?: boolean;
    }[];
    expect(stats.reduce((sum, r) => sum + (r.secondary ? 0 : r.total), 0)).toBe(90);
    for (const [field, count] of [
      ["review", 20],
      ["finalApproval", 14],
      ["completed", 16],
    ] as const) {
      expect(stats.reduce((sum, r) => sum + (r.secondary ? 0 : r[field]), 0)).toBe(count);
    }
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("response", (r) => {
      if (r.status() >= 500) errors.push(new URL(r.url()).pathname);
    });
    for (const width of [1920, 1280, 390, 360]) {
      await page.setViewportSize({ width, height: width > 500 ? 991 : 844 });
      const before = Date.now();
      const response = await page.goto("/projects/" + projectId);
      expect(response?.ok()).toBe(true);
      const html = (await response!.text()).replace(
        /<script\b[^>]*>[\s\S]*?<\/script>/gi,
        "",
      );
      expect(html).toContain(projectTitle);
      // Cards well outside the current week must be present before client queries.
      expect(html).toMatch(/<article\b[^>]*draggable/);
      expect(html).toContain("QA-074");
      expect(html).not.toContain("QA-099");
      const cards = page.locator("article[draggable]");
      await expect(cards).toHaveCount(74, { timeout: 25000 });
      await expect(page.locator("main .app-card").first()).toHaveCSS(
        "animation-name",
        "none",
      );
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
      await expect(page.getByText("Pending review 20", { exact: true })).toBeVisible();
      await expect(
        page.getByText("Awaiting final approval 14", { exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: info.outputPath("board-" + width + ".png"),
        animations: "disabled",
      });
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
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/projects/" + projectId);
    const finalActions = page.getByRole("button", { name: "Mark done", exact: true });
    await expect(finalActions).toHaveCount(14);
    const saved = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith("/move"),
    );
    await finalActions.first().click();
    expect((await saved).status()).toBe(200);
    await expect(finalActions).toHaveCount(13);
    await expect(
      page.getByRole("button", { name: "Completed tasks · 17" }),
    ).toBeVisible();
    await page.reload();
    await expect(finalActions).toHaveCount(13);
    await expect(page.locator('button[aria-label^="Open completed task"]')).toHaveCount(
      17,
    );
    // All projects need an owner at commit time. Only create fixtures under fresh IDs.
    await db.query(
      `with added as (
        insert into projects(id,owner_id,title,icon_key,color_key,time_zone)
        select id,$1,'Dashboard '||n,'Rocket','orange','UTC'
        from unnest($2::uuid[]) with ordinality as x(id,n) returning id,owner_id
      )
      insert into project_memberships(project_id,user_id,role)
      select id,owner_id,'OWNER' from added`,
      [owner, dashboardProjects],
    );
    await db.query(
      `insert into tasks(project_id,created_by,title,scheduled_date,scheduled_time_zone,assignee_id)
       select $1,$2,'Scroll QA '||n,(now() at time zone p.time_zone)::date,p.time_zone,p.id
       from profiles p cross join generate_series(1,100) as n where p.id=$2`,
      [dashboardProjects[0], owner],
    );
    const dashboard = await page.goto("/dashboard");
    expect(dashboard?.ok()).toBe(true);
    const rendered = (await dashboard!.text()).replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/gi,
      "",
    );
    expect(rendered).toContain("Scroll QA ");
    const today = page.getByRole("region", { name: "Today's tasks" });
    await expect(page.locator("main .app-card").first()).toHaveCSS(
      "animation-name",
      "none",
    );
    await expect(today.getByText(/^Scroll QA \d+$/)).toHaveCount(100);
    const projects = page.getByRole("region", { name: "Project summaries" });
    for (const [width, height] of [
      [1920, 991],
      [1366, 768],
      [1280, 720],
      [1024, 680],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const list of [today, projects]) {
        await expect(list).toBeVisible();
        const movement = await list.evaluate((el) => {
          el.scrollTop = 0;
          el.scrollTop = el.scrollHeight;
          return el.scrollTop;
        });
        expect(movement).toBeGreaterThan(0);
        await expect(list.locator(":scope > *").last()).toBeInViewport();
        await list.hover();
        await page.mouse.wheel(0, 800);
        await expect
          .poll(() =>
            page
              .locator("[data-app-content], main")
              .evaluateAll((els) =>
                els.map((el) =>
                  Math.max(el.scrollTop, el.scrollHeight - el.clientHeight),
                ),
              ),
          )
          .toEqual([0, 0]);
      }
    }
    await page.getByRole("tab", { name: "Management overview" }).click();
    const workload = page.getByRole("region", { name: "Workload", exact: true });
    await expect(workload).toBeVisible();
    expect(
      await workload.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      }),
    ).toBeGreaterThan(0);
    expect(
      await page.locator("main").evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await db.query("delete from projects where id=any($1::uuid[])", [dashboardProjects]);
    await db.query("delete from projects where id=$1", [projectId]);
    await db.end();
  }
});
