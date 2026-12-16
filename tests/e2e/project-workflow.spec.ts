import { Pool } from "pg";
import { expect, test } from "./fixtures";
test.use({
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
});
test("project reorder, audit, graph and private voice round trip", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  const email = process.env.E2E_EMAIL ?? process.env.SEED_ADMIN_EMAIL,
    password = process.env.E2E_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD,
    dsn = process.env.DATABASE_URL;
  test.skip(
    !email ||
      !password ||
      !dsn ||
      !["localhost", "127.0.0.1"].includes(new URL(dsn).hostname),
    "Local seeded account required",
  );
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  const pool = new Pool({ connectionString: dsn, max: 1 }),
    headers = { origin: new URL(baseURL!).origin };
  const signin = await page.request.post("/api/auth/signin", {
    headers,
    data: { email, password },
  });
  expect(signin.status()).toBe(200);
  const name = "Workflow " + crypto.randomUUID().slice(0, 8);
  const create = await page.request.post("/api/projects", {
    headers,
    data: { title: name, iconKey: "Rocket", colorKey: "orange", timeZone: "UTC" },
  });
  expect(create.status()).toBe(201);
  const projectId = (await create.json()).data.id;
  const ids: string[] = [];
  try {
    for (const [index, title] of ["First task", "Second task", "Third task"].entries()) {
      const res = await page.request.post("/api/tasks", {
        headers,
        data: {
          projectId,
          title,
          scheduledDate: "2020-01-01",
          scheduledTimeZone: "UTC",
          deadlineAt: index === 1 ? "2020-01-02T10:00:00Z" : null,
        },
      });
      expect(res.status()).toBe(201);
      ids.push((await res.json()).data.id);
    }
    const mobile = testInfo.project.name === "mobile";
    if (!mobile) {
      await page.goto("/dashboard");
      const views = page.getByRole("tablist", { name: "Dashboard views" });
      const work = views.getByRole("tab", { name: "My work" });
      const reportTab = views.getByRole("tab", { name: "Management overview" });
      await expect(work).toHaveAttribute("aria-selected", "true");
      await work.press("ArrowRight");
      await expect(reportTab).toBeFocused();
      await expect(reportTab).toHaveAttribute("aria-selected", "true");
      await reportTab.press("ArrowLeft");
      await expect(work).toBeFocused();
      await reportTab.click();
      await expect(
        page.getByRole("tabpanel", { name: "Management overview" }),
      ).toBeVisible();
      const feed = page.getByRole("region", { name: "Management activity", exact: true });
      await expect(feed).toBeVisible();
      for (const [width, height] of [
        [1920, 991],
        [1707, 979],
        [1366, 768],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(() =>
            page
              .locator("[data-app-content], main")
              .evaluateAll((nodes) =>
                nodes.every((el) => el.scrollHeight <= el.clientHeight + 1),
              ),
          )
          .toBe(true);
        await expect(feed).toHaveCSS("overflow-y", "auto");
        expect(
          await feed.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
        ).toBe(true);
      }
      await page.setViewportSize({ width: 1280, height: 1800 });
    }
    await page.goto(`/projects/${projectId}`);
    await expect(page.getByRole("button", { name: "Missed tasks · 1" })).toBeVisible();
    const cards = page.locator("article[draggable=true]");
    const moved = () =>
      page.waitForResponse(
        (r) =>
          r.request().method() === "POST" && r.url().endsWith(`/tasks/${ids[2]}/move`),
      );
    const third = cards.filter({ hasText: "Third task" });
    if (mobile) {
      const up = third.locator("..").getByRole("button", { name: "Move up" });
      for (let step = 0; step < 2; step++) {
        const response = moved();
        await up.click();
        expect((await response).status()).toBe(200);
      }
    } else {
      const response = moved();
      await third.dragTo(cards.filter({ hasText: "First task" }), {
        sourcePosition: { x: 10, y: 15 },
        targetPosition: { x: 14, y: 20 },
      });
      expect((await response).status()).toBe(200);
    }
    await page.reload();
    await expect(cards.first()).toContainText("Third task");
    const report = await page.request.get(
      `/api/dashboard/executive?projectId=${projectId}&eventType=TASK_REORDERED`,
    );
    expect(report.status()).toBe(200);
    const data = (await report.json()).data;
    expect(data.workload[0]).toMatchObject({ total: 3, overdue: 1 });
    expect(data.activity.items[0].taskId).toBe(ids[2]);
    if (!mobile) {
      for (const title of ["In progress", "Pending review", "To do"]) {
        const target = page
          .getByRole("heading", { name: title, exact: true })
          .locator("xpath=ancestor::section[1]");
        const response = moved();
        await third.dragTo(target, { targetPosition: { x: 65, y: 30 } });
        expect((await response).status()).toBe(200);
        await expect(target).toContainText("Third task");
        await expect(third).toHaveAttribute("draggable", "true");
      }
    }
    await page.getByText("Filter and sort", { exact: true }).click();
    await page.getByRole("combobox", { name: "Deadline", exact: true }).click();
    await page.getByRole("option", { name: "Overdue", exact: true }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Second task");
    const warning = cards.getByRole("button", { name: /^Overdue ·/ });
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toBeHidden();
    if (mobile) await warning.tap();
    else await warning.hover();
    await expect(tooltip).toContainText("2020");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await page.getByRole("button", { name: "Reset filters" }).click();
    await page.getByRole("button", { name: "Graph", exact: true }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      await expect
        .poll(() =>
          page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        )
        .toBe(true);
    }
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open Second task" }).click();
    await expect(page.getByRole("dialog", { name: "Task details" })).toBeVisible();
    const details = page.getByRole("dialog", { name: "Task details" });
    const projectField = details.getByRole("combobox", { name: "Project", exact: true });
    await expect(projectField).toContainText(name);
    for (const label of ["In progress", "To do"]) {
      const field = details.getByRole("combobox", { name: "Task status" });
      await field.click();
      const changed = page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          r.url().endsWith("/tasks/" + ids[1] + "/move"),
      );
      await page.getByRole("option", { name: label, exact: true }).click();
      expect((await changed).status()).toBe(200);
      await expect(field).toContainText(label);
    }
    const titleField = details.getByRole("textbox", { name: "Title", exact: true });
    await titleField.fill(
      "\u0628\u0631\u0631\u0633\u06cc API v2 \u0628\u0631\u0627\u06cc \u0645\u0648\u0628\u0627\u06cc\u0644",
    );
    await expect(titleField).toHaveCSS("direction", "rtl");
    await expect(titleField).toHaveCSS("font-family", /Vazirmatn/);
    await titleField.fill("Second task");
    await expect(titleField).toHaveCSS("direction", "ltr");
    await expect(projectField).toContainText(name);
    const squares = await details.evaluate((dialog) => {
      const controls = [
        dialog.querySelector('button[aria-label="Close dialog"]'),
        ...Array.from(
          dialog.querySelectorAll("input[type=radio]"),
          (n) => n.parentElement,
        ),
      ];
      return controls.map((el) => {
        const rect = el!.getBoundingClientRect();
        return rect.width > 0 && Math.abs(rect.width - rect.height) < 1;
      });
    });
    expect(squares).toEqual([true, true, true, true, true, true]);
    const anon = await page.context().browser()!.newContext({ baseURL });
    try {
      expect((await anon.request.get(`/api/tasks/${ids[1]}`)).status()).toBe(401);
    } finally {
      await anon.close();
    }
    await page.goto(`/tasks/${ids[1]}`);
    await context.grantPermissions(["microphone"], { origin: headers.origin });
    await page.getByText("Voice attachments", { exact: true }).click();
    const fileInput = page.getByLabel("Choose audio file");
    await fileInput.setInputFiles({
      name: "too-short.wav",
      mimeType: "audio/wav",
      buffer: Buffer.alloc(0),
    });
    await expect(page.getByText(/Choose audio between/)).toBeVisible();
    await page.getByRole("button", { name: "Record voice" }).click();
    const stop = page.getByRole("button", { name: "Stop recording" });
    await expect(stop).toBeVisible();
    // Accumulate at least two MediaRecorder time slices from Chromium's synthetic microphone.
    await page.waitForTimeout(1200);
    await stop.click();
    await expect(page.getByLabel("Recording preview")).toBeVisible();
    const attached = page.waitForResponse(
      (r) => r.request().method() === "PATCH" && r.url().includes("/attachments/upload"),
    );
    await page.getByRole("button", { name: "Attach recording" }).click();
    expect((await attached).status()).toBe(200);
    const audio = page.locator("article audio");
    await expect(audio).toHaveCount(1);
    await expect(audio).not.toHaveAttribute("controls");
    await page.getByRole("button", { name: "Play voice note" }).click();
    await expect
      .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "Pause voice note" }).click();
    await expect
      .poll(() => audio.evaluate((el: HTMLAudioElement) => el.paused))
      .toBe(true);
    await page.getByRole("button", { name: /Playback speed/ }).click();
    expect(await audio.evaluate((el: HTMLAudioElement) => el.playbackRate)).toBe(1.25);
    const seek = page.getByRole("slider", { name: "Seek voice note" });
    await expect(seek).toBeEnabled();
    await seek.press("Home");
    await expect
      .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
      .toBeLessThan(0.1);
    await seek.press("ArrowRight");
    await expect
      .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "Replay", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Seek voice note" })).toBeVisible();
    await audio
      .locator("..")
      .screenshot({ path: testInfo.outputPath("player.png"), animations: "disabled" });
    await page.screenshot({
      path: testInfo.outputPath("voice-task.png"),
      animations: "disabled",
    });
    await page.getByRole("button", { name: "Delete recording" }).click();
    const removed = page.waitForResponse(
      (r) =>
        r.request().method() === "DELETE" &&
        r.url().includes(`/tasks/${ids[1]}/attachments/`),
    );
    await page
      .getByRole("dialog", { name: "Delete recording?" })
      .getByRole("button", { name: "Delete recording", exact: true })
      .click();
    expect((await removed).status()).toBe(200);
    await expect(audio).toHaveCount(0);
    const history = await page.request.get(`/api/tasks/${ids[1]}/activity`);
    expect(
      (await history.json()).data.map((e: { eventType: string }) => e.eventType),
    ).toEqual(expect.arrayContaining(["ATTACHMENT_ADDED", "ATTACHMENT_REMOVED"]));
    const first = (await (await page.request.get(`/api/tasks/${ids[0]}`)).json()).data;
    const archived = await page.request.delete(`/api/tasks/${first.id}`, {
      headers,
      data: { version: first.version },
    });
    expect(archived.status()).toBe(200);
    await page.goto(`/projects/${projectId}`);
    await expect(cards).toHaveCount(2);
    const completedTab = page.getByRole("button", { name: "Completed tasks · 0" });
    await expect(completedTab).toBeVisible();
    await completedTab.click();
    const figure = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "No completed tasks" }) })
      .locator('svg[role="presentation"] path')
      .first();
    await expect(figure).toBeVisible();
    for (const dark of [false, true]) {
      await page.evaluate(
        (enabled) => document.documentElement.classList.toggle("dark", enabled),
        dark,
      );
      await expect(figure).toHaveCSS(
        "fill",
        dark ? "rgb(255, 255, 255)" : "rgb(200, 97, 63)",
      );
    }
    await page.getByRole("button", { name: "Archived", exact: true }).click();
    const restored = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" && r.url().endsWith(`/tasks/${first.id}/restore`),
    );
    await page.getByRole("button", { name: "Restore First task" }).click();
    expect((await restored).status()).toBe(200);
    await expect(cards).toHaveCount(3);
  } finally {
    for (const id of ids) {
      const res = await page.request.get(`/api/tasks/${id}/attachments`);
      if (res.ok())
        for (const item of (await res.json()).data)
          await page.request.delete(`/api/tasks/${id}/attachments/${item.id}`, {
            headers,
          });
    }
    await page.goto("/projects");
    await pool.query("delete from projects where id=$1", [projectId]);
    await pool.end();
  }
});
