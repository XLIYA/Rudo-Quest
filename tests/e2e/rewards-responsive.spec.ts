import { Pool } from "pg";
import { expect, test } from "./fixtures";

const email = process.env.E2E_EMAIL ?? process.env.SEED_ADMIN_EMAIL;
const password = process.env.E2E_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD;
const databaseUrl = process.env.DATABASE_URL;
const localDatabase =
  databaseUrl && ["localhost", "127.0.0.1"].includes(new URL(databaseUrl).hostname);

test("responsive navigation, task difficulty, and atomic reward lifecycle", async ({
  page,
}, testInfo) => {
  test.skip(
    !email || !password || !localDatabase,
    "Requires disposable local database and seeded account.",
  );
  test.setTimeout(180_000);
  const pool = new Pool({ connectionString: databaseUrl, ssl: false, max: 1 });
  let projectId: string | undefined;
  try {
    let assignmentRequests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/tasks/assigned") assignmentRequests++;
    });
    await page.goto("/login");
    await page.getByLabel("Email").fill(email!);
    await page.getByLabel("Password", { exact: true }).fill(password!);
    const signInResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/auth/signin",
    );
    await page.getByRole("button", { name: "Sign in" }).click();
    const signInResponse = await signInResponsePromise;
    expect(signInResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 });
    await expect(page.locator("[data-shell-hydrated='true']")).toBeVisible();
    const accountTrigger = page.getByRole("button", { name: "Open account menu" });
    await accountTrigger.click();
    await expect(page.getByRole("menu", { name: "Account" })).toBeVisible();
    await accountTrigger.click();
    expect(assignmentRequests).toBe(0);
    const assignments = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/tasks/assigned",
    );
    const sidebar = page.getByRole("complementary", {
      name: "Task and primary navigation",
    });
    if (testInfo.project.name === "mobile") {
      const mobileSidebarTrigger = page.getByRole("button", {
        name: "Open task sidebar",
      });
      await expect(mobileSidebarTrigger).toBeVisible();
      await expect(
        sidebar.getByRole("button", { name: "Expand task sidebar" }),
      ).toBeHidden();
      await mobileSidebarTrigger.click();
      expect((await assignments).status()).toBe(200);
      await expect(sidebar).toBeVisible();
      await expect(
        sidebar.getByRole("heading", { name: "Assigned to me" }),
      ).toBeVisible();
      await page
        .locator("header")
        .first()
        .getByRole("button", { name: "Close task sidebar" })
        .click();
    } else {
      await expect(
        sidebar.getByRole("button", { name: "Expand task sidebar" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Open task sidebar" })).toBeHidden();
      await sidebar.getByRole("button", { name: "Expand task sidebar" }).click();
      expect((await assignments).status()).toBe(200);
      await expect(
        sidebar.getByRole("button", { name: "Collapse task sidebar" }),
      ).toBeVisible();
      await expect(
        sidebar.getByRole("heading", { name: "Assigned to me" }),
      ).toBeVisible();
      await sidebar.getByRole("button", { name: "Collapse task sidebar" }).click();
    }

    expect(assignmentRequests).toBe(1);
    const url = "/api/dashboard?from=2026-12-14&to=2026-12-20";
    const [full, chart] = await Promise.all([
      page.request.get(url),
      page.request.get(url + "&view=heatmap"),
    ]);
    expect(full.status()).toBe(200);
    expect(chart.status()).toBe(200);
    expect((await chart.json()).data).toEqual({
      heatmap: (await full.json()).data.heatmap,
    });

    await page
      .locator("header")
      .first()
      .getByRole("button", { name: /Notifications/ })
      .click();
    const notificationPreview = page.getByRole("region", {
      name: "Notification preview",
    });
    await expect(notificationPreview).toBeVisible();
    await expect(
      notificationPreview.getByRole("link", { name: "View All" }),
    ).toHaveAttribute("href", "/notifications");
    await notificationPreview.getByRole("link", { name: "View All" }).click();
    await expect(page).toHaveURL(/\/notifications$/);
    await page.goto("/dashboard");
    await page.setViewportSize({ width: 1920, height: 1111 });
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page
          .locator("[data-app-content]")
          .evaluate((el) => el.scrollHeight - el.clientHeight),
      )
      .toBeLessThanOrEqual(1);
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("dashboard-desktop.png"),
    });
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect
      .poll(() =>
        page
          .locator("[data-app-content]")
          .evaluate((el) => el.scrollHeight - el.clientHeight),
      )
      .toBeLessThanOrEqual(1);
    const heatmap = page.getByLabel("Last 13 weeks task completion heatmap");
    expect(
      await heatmap
        .locator("[tabindex]")
        .last()
        .evaluate(
          (cell) =>
            cell.getBoundingClientRect().bottom <=
            cell.closest("section")!.getBoundingClientRect().bottom - 16,
        ),
    ).toBe(true);
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("dashboard-laptop.png"),
    });
    const origin = new URL(page.url()).origin;
    const headers = { origin };
    const projectTitle = `A deliberately long project title for mobile layout ${crypto.randomUUID().slice(0, 8)}`;
    const projectResponse = await page.request.post("/api/projects", {
      headers,
      data: {
        title: projectTitle,
        description: null,
        iconKey: "Rocket",
        colorKey: "orange",
        timeZone: "UTC",
      },
    });
    expect(projectResponse.status()).toBe(201);
    projectId = (await projectResponse.json()).data.id;
    const currentUserId = (await (await page.request.get("/api/me")).json()).data.id;
    const createdTasks: { id: string; version: number }[] = [];
    for (const difficulty of [2, 5]) {
      const response = await page.request.post("/api/tasks", {
        headers,
        data: {
          title: `Reward task difficulty ${difficulty}`,
          projectId,
          assigneeId: currentUserId,
          difficulty,
          scheduledDate: new Date().toISOString().slice(0, 10),
          scheduledTimeZone: "UTC",
        },
      });
      expect(response.status()).toBe(201);
      const created = (await response.json()).data;
      expect(created.difficulty).toBe(difficulty);
      createdTasks.push({ id: created.id, version: created.version });
    }
    const staleReward = await page.request.post(`/api/projects/${projectId}/rewards`, {
      headers,
      data: {
        title: "Stale selection",
        amountToman: 10_000_000,
        deadline: "2099-01-01T00:00:00Z",
        tasks: createdTasks.map((task, index) => ({
          ...task,
          version: index === 0 ? 99 : task.version,
        })),
      },
    });
    expect(staleReward.status()).toBe(409);
    expect(
      (await (await page.request.get(`/api/projects/${projectId}/rewards`)).json()).data,
    ).toEqual([]);
    for (const task of createdTasks) {
      const persisted = (await (await page.request.get(`/api/tasks/${task.id}`)).json())
        .data;
      expect(persisted.rewardId).toBeNull();
      expect(persisted.version).toBe(task.version);
    }
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(`/projects/${projectId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/deliberately long/);
    const mobileNav = page.getByRole("navigation", { name: "Mobile primary" });
    await expect(mobileNav.getByRole("link")).toHaveCount(3);
    await expect(
      mobileNav.getByRole("link", { name: /Profile|Notifications/ }),
    ).toHaveCount(0);
    await expect(mobileNav.getByRole("link", { name: "Projects" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      mobileNav.getByRole("link", { name: "Projects" }).locator("[data-nav-icon]"),
    ).toHaveClass(/bg-brand-soft/);
    const viewport = await page.context().newCDPSession(page);
    await viewport.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top: 59, bottom: 34 },
    });
    const addTask = page.locator("[data-mobile-add-task]");
    await expect(addTask).toBeVisible();
    await expect(mobileNav.locator("[data-mobile-add-task]")).toHaveCount(0);
    const navBounds = (await mobileNav.boundingBox())!;
    const addBounds = (await addTask.boundingBox())!;
    expect(navBounds.height - 34).toBe(50);
    expect(navBounds.y + navBounds.height).toBe(667);
    expect(addBounds.width).toBeGreaterThanOrEqual(44);
    expect(addBounds.y + addBounds.height).toBeLessThanOrEqual(navBounds.y - 10);
    expect(addBounds.x).toBeGreaterThan(375 / 2);
    for (const control of ["Open task sidebar", "Open account menu"]) {
      const trigger = page.getByRole("button", { name: control });
      expect((await trigger.boundingBox())!.y).toBeGreaterThanOrEqual(59);
    }
    await addTask.click();
    const createSheet = page.getByRole("dialog", { name: "Create project task" });
    await expect(createSheet).toBeVisible();
    const closeSheet = createSheet.getByRole("button", { name: "Close dialog" });
    expect((await closeSheet.boundingBox())!.y).toBeGreaterThanOrEqual(59);
    const dateTrigger = createSheet.getByRole("button", {
      name: "Open Deadline date calendar",
    });
    await dateTrigger.click();
    await expect(
      page.getByRole("combobox", { name: "Month", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dateTrigger).toBeFocused();
    await closeSheet.click();
    await expect(createSheet).toBeHidden();
    const mobileNotificationButton = page
      .locator("header")
      .first()
      .getByRole("button", { name: /Notifications/ });
    await mobileNotificationButton.click();
    await expect(notificationPreview).toBeVisible();
    const mobilePreviewBounds = await notificationPreview.evaluate((panel) => {
      const rect = panel.getBoundingClientRect();
      const header = document.querySelector("header")!.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        headerBottom: header.bottom,
      };
    });
    expect(mobilePreviewBounds.left).toBeGreaterThanOrEqual(0);
    expect(mobilePreviewBounds.right).toBeLessThanOrEqual(375);
    expect(mobilePreviewBounds.top).toBeGreaterThanOrEqual(
      mobilePreviewBounds.headerBottom,
    );
    await expect(page).toHaveURL(new RegExp(`/projects/${projectId}$`));
    await notificationPreview.getByRole("link", { name: "View All" }).click();
    await expect(page).toHaveURL(/\/notifications$/);
    await expect(addTask).toHaveCount(0);
    await viewport.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
    await viewport.detach();
    await page.goto("/weekly?weekStart=2026-12-14&date=2026-12-16");
    await addTask.click();
    await expect(page.getByLabel("Add a task", { exact: true })).toBeFocused();
    expect(new URL(page.url()).searchParams.get("date")).toBe("2026-12-16");
    await page.getByRole("button", { name: "Cancel quick add" }).click();
    await expect(addTask).toBeVisible();
    await page.goto("/weekly");
    await expect(page.getByRole("button", { name: "Open task sidebar" })).toBeVisible();
    await expect(sidebar).toBeHidden();
    await page.getByRole("button", { name: "Open task sidebar" }).click();
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("heading", { name: "Assigned to me" })).toBeVisible();
    const sidebarBounds = await sidebar.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, viewportHeight: innerHeight };
    });
    expect(sidebarBounds.top).toBe(0);
    expect(sidebarBounds.bottom).toBe(sidebarBounds.viewportHeight);
    const projectTaskGroup = sidebar.getByRole("region", {
      name: `${projectTitle} tasks`,
    });
    const assignedProjectTask = projectTaskGroup.getByRole("link", {
      name: /Reward task difficulty 2/,
    });
    await expect(assignedProjectTask).toHaveAttribute("href", `/projects/${projectId}`);
    await assignedProjectTask.click();
    await expect(page).toHaveURL(new RegExp(`/projects/${projectId}$`));
    await expect(sidebar).toBeHidden();
    // The development indicator can cover the mobile header. Production has no portal.
    await page.locator("nextjs-portal").evaluateAll((portals) => {
      for (const portal of portals) (portal as HTMLElement).style.pointerEvents = "none";
    });
    await page
      .locator("header")
      .first()
      .getByRole("button", { name: "Open account menu" })
      .click();
    const mobileAccountMenu = page.getByRole("menu", { name: "Account" });
    await expect(mobileAccountMenu).toBeVisible();
    await expect(
      mobileAccountMenu.getByRole("menuitem", { name: /Settings/ }),
    ).toBeVisible();
    await expect(
      mobileAccountMenu.getByRole("menuitem", { name: /Sign out/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    for (const width of [320, 360, 375, 414]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 812 });
      expect(
        await page.locator('meta[name="viewport"]').getAttribute("content"),
      ).toContain("viewport-fit=cover");
      const headerMetrics = await page
        .locator("header")
        .first()
        .evaluate((header) => ({
          height: header.getBoundingClientRect().height,
          safeTop: Number.parseFloat(getComputedStyle(header).paddingTop),
        }));
      expect(headerMetrics.height - headerMetrics.safeTop).toBeLessThanOrEqual(56);
      const navMetrics = await mobileNav.locator("a").evaluateAll((links) =>
        links.map((link) => {
          const rect = link.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            width: rect.width,
            height: rect.height,
          };
        }),
      );
      expect(navMetrics).toHaveLength(3);
      expect(
        navMetrics.every(
          (item, index) =>
            item.width >= 44 &&
            item.height >= 44 &&
            item.left >= (navMetrics[index - 1]?.right ?? 0) &&
            item.right <= width,
        ),
      ).toBe(true);
      await mobileNotificationButton.click();
      await expect(notificationPreview).toBeVisible();
      const previewBounds = await notificationPreview.evaluate((panel) => {
        const rect = panel.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
        };
      });
      expect(previewBounds.left).toBeGreaterThanOrEqual(0);
      expect(previewBounds.right).toBeLessThanOrEqual(width);
      expect(previewBounds.top).toBeGreaterThanOrEqual(0);
      expect(previewBounds.bottom).toBeLessThanOrEqual(width === 320 ? 568 : 812);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
      await mobileNotificationButton.click();
      await expect(notificationPreview).toBeHidden();
    }
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(
      page.getByLabel("Difficulty 5 of 5: Very hard", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("project-mobile.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: /Reward task difficulty 5/ })
      .first()
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath("kanban-mobile.png"),
      animations: "disabled",
    });
    await page.getByRole("button", { name: "Add reward", exact: true }).click();
    await page.getByLabel("Reward title").fill("Thursday delivery");
    await page.getByLabel("Total amount (toman)").fill("10000000");
    await page.getByLabel("Approval date", { exact: true }).fill("2099-01-01");
    await page.getByRole("button", { name: "Open Approval date calendar" }).click();
    await expect(page.locator("[data-slot=calendar]")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("reward-calendar-mobile.png"),
      animations: "disabled",
    });
    await page
      .locator("[data-slot=calendar] button[data-day]")
      .filter({ hasText: /^2$/ })
      .click();
    await expect(page.getByLabel("Approval date", { exact: true })).toHaveValue(
      "2099-01-02",
    );
    await page.getByLabel("Approval date", { exact: true }).fill("2099-01-01");
    await page.getByRole("checkbox", { name: "Reward task difficulty 2" }).check();
    await page.getByRole("checkbox", { name: "Reward task difficulty 5" }).check();
    await page.getByRole("button", { name: "Create reward for 2 tasks" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const boardHeader = page
      .getByRole("heading", { name: "Project task board" })
      .locator("xpath=ancestor::header[1]");
    const rewardButton = boardHeader.getByRole("button", { name: /Task rewards ·/ });
    await expect(rewardButton).toHaveAttribute("aria-haspopup", "dialog");
    await rewardButton.click();
    const overview = page.getByRole("dialog", { name: "Task rewards", exact: true });
    await expect(overview).toBeVisible();
    await expect(page.getByText("10,000,000 toman total")).toBeVisible();
    expect(await overview.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
      true,
    );
    await expect(page.getByText("Task reward created", { exact: true })).toBeHidden();
    await expect(overview).toBeInViewport();
    await page.screenshot({
      path: testInfo.outputPath("reward-overview.png"),
      animations: "disabled",
    });
    await expect(page.locator("article[data-reward=true]")).toHaveCount(3);
    await overview.getByRole("button", { name: "Task details", exact: true }).click();
    await expect(
      overview.getByRole("button", { name: "Cancel reward", exact: true }),
    ).toBeVisible();
    await expect(
      overview.getByRole("button", { name: "Update allocation", exact: true }),
    ).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(overview).toBeHidden();
    const rewardsResponse = await page.request.get(`/api/projects/${projectId}/rewards`);
    expect(rewardsResponse.status()).toBe(200);
    const reward = (await rewardsResponse.json()).data[0] as {
      id: string;
      taskIds: string[];
      version: number;
    };
    const ledgerUrl = `/api/projects/${projectId}/rewards/ledger`;
    const allocation = {
      action: "allocate",
      rewardId: reward.id,
      taskId: reward.taskIds[0],
      amount: 6000000,
      version: reward.version,
    };
    expect(
      (await page.request.patch(ledgerUrl, { headers, data: allocation })).status(),
    ).toBe(200);
    expect(
      (await page.request.patch(ledgerUrl, { headers, data: allocation })).status(),
    ).toBe(409);
    expect(
      (
        await page.request.patch(ledgerUrl, {
          headers,
          data: { ...allocation, amount: 5000000, version: reward.version + 1 },
        })
      ).status(),
    ).toBe(200);
    const premature = await page.request.patch(
      `/api/projects/${projectId}/rewards/${reward.id}`,
      { headers, data: { version: reward.version, action: "approve" } },
    );
    expect(premature.status()).toBe(409);
    for (const id of reward.taskIds) {
      const taskResponse = await page.request.get(`/api/tasks/${id}`);
      const task = (await taskResponse.json()).data;
      const submit = await page.request.post(`/api/tasks/${id}/move`, {
        headers,
        data: { version: task.version, status: "PENDING_REVIEW" },
      });
      expect(submit.status()).toBe(200);
      task.version = (await submit.json()).data.version;
      const beforeApproval = (await (await page.request.get(ledgerUrl)).json()).data;
      const review = await page.request.post(`/api/tasks/${id}/move`, {
        headers,
        data: { version: task.version, status: "COMPLETE" },
      });
      expect(review.status()).toBe(200);
      const reviewed = (await review.json()).data;
      expect(reviewed).toMatchObject({ status: "COMPLETE", completedAt: null });
      expect((await (await page.request.get(ledgerUrl)).json()).data).toMatchObject({
        earned: beforeApproval.earned,
        completed: beforeApproval.completed,
      });
      task.version = reviewed.version;
      const complete = await page.request.post(`/api/tasks/${id}/complete`, {
        headers,
        data: { version: task.version },
      });
      expect(complete.status()).toBe(200);
    }
    await page.reload();
    await page.getByRole("button", { name: /Task rewards ·/ }).click();
    await expect(page.getByText("Recorded in internal ledger")).toBeVisible();
    const ledger = (await (await page.request.get(ledgerUrl)).json()).data;
    expect(ledger).toMatchObject({
      earned: 10000000,
      allocated: 10000000,
      eligible: 2,
      completed: 2,
      remaining: 0,
    });
    const id = reward.taskIds[0]!;
    const completed = (await (await page.request.get(`/api/tasks/${id}`)).json()).data;
    const reopened = await page.request.post(`/api/tasks/${id}/reopen`, {
      headers,
      data: { version: completed.version },
    });
    expect(reopened.status()).toBe(200);
    const version = (await reopened.json()).data.version;
    const decisions = await Promise.all(
      [0, 1].map(() =>
        page.request.post(`/api/tasks/${id}/complete`, { headers, data: { version } }),
      ),
    );
    expect(decisions.map((d) => d.status()).sort()).toEqual([200, 409]);
    const recompleted = (await (await page.request.get(ledgerUrl)).json()).data;
    expect(recompleted.earned).toBe(10000000);
    expect(recompleted.items).toHaveLength(2);
    const correction = {
      action: "adjust",
      id: crypto.randomUUID(),
      taskId: id,
      delta: -10,
      reason: "Recorded correction",
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(
        (await page.request.patch(ledgerUrl, { headers, data: correction })).status(),
      ).toBe(200);
    }
    const corrected = (await (await page.request.get(ledgerUrl)).json()).data;
    expect(corrected.earned).toBe(9999990);
    expect(corrected.adjustments).toHaveLength(1);
    await page.goto("/weekly");
    await expect(mobileNav.getByRole("link", { name: "Weekly" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const heading = await page
      .getByRole("heading", { name: "Weekly", exact: true })
      .boundingBox();
    const previous = await page
      .getByRole("button", { name: "Previous week" })
      .boundingBox();
    expect(Math.abs(heading!.y - previous!.y)).toBeLessThan(16);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("weekly-mobile.png"),
      fullPage: true,
    });
    await page.goto("/notifications");
    await expect(
      page.getByRole("heading", { name: "Notifications", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("notifications-mobile.png"),
      fullPage: true,
    });
  } finally {
    if (projectId) {
      await pool.query(
        "delete from task_reward_adjustments where task_id in (select id from tasks where project_id=$1)",
        [projectId],
      );
      // Remove only this test's local fixture, including the circular reward relation.
      await pool.query(
        "delete from task_reward_entries where reward_id in (select id from task_rewards where project_id=$1)",
        [projectId],
      );
      await pool.query(
        "update tasks set reward_id = null, version = version + 1 where project_id = $1",
        [projectId],
      );
      await pool.query("delete from projects where id = $1", [projectId]);
    }
    await pool.end();
  }
});
