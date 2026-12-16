import { createClient } from "@supabase/supabase-js";
import { Pool } from "pg";
import { expect, test } from "./fixtures";
test("enforces project access, shared assignments, reversals and permanent deletion", async ({
  page,
  browser,
  baseURL,
}, info) => {
  const dsn = process.env.DATABASE_URL,
    url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.SEED_ADMIN_EMAIL,
    password = process.env.SEED_ADMIN_PASSWORD;
  test.skip(
    info.project.name !== "chromium" ||
      !email ||
      !password ||
      !key ||
      ![dsn, url, baseURL].every(
        (s) => s && ["127.0.0.1", "localhost"].includes(new URL(s).hostname),
      ),
    "Requires isolated local Supabase.",
  );
  const admin = createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    pool = new Pool({ connectionString: dsn }),
    headers = { origin: new URL(baseURL!).origin };
  const temp = crypto.randomUUID(),
    member = { email: temp + "@example.test", password: temp + "Pass!" };
  const result = await admin.auth.admin.createUser({
    ...member,
    email_confirm: true,
    user_metadata: { name: "QA member", time_zone: "UTC" },
  });
  const id = result.data.user!.id;
  const ctx = await browser.newContext({ baseURL });
  let project = "";
  let otherProject = "";
  try {
    for (const [request, data] of [
      [page.request, { email, password }],
      [ctx.request, member],
    ] as const)
      expect((await request.post("/api/auth/signin", { headers, data })).status()).toBe(
        200,
      );
    const created = await page.request.post("/api/projects", {
      headers,
      data: {
        title: "Role QA " + temp,
        iconKey: "Rocket",
        colorKey: "orange",
        timeZone: "UTC",
      },
    });
    expect(created.status()).toBe(201);
    project = (await created.json()).data.id;
    const p = "/api/projects/" + project;
    const owner = (
      await pool.query("select owner_id from projects where id=$1", [project])
    ).rows[0].owner_id;
    await pool.query(
      "insert into project_memberships(project_id,user_id,role) values($1,$2,'MEMBER')",
      [project, id],
    );
    const res = await page.request.post("/api/tasks", {
      headers,
      data: {
        projectId: project,
        title: "Shared task",
        scheduledDate: "2026-12-16",
        scheduledTimeZone: "UTC",
        assigneeId: owner,
        additionalAssigneeIds: [id],
      },
    });
    expect(res.status()).toBe(201);
    const task = (await res.json()).data,
      t = "/api/tasks/" + task.id;
    expect(task.assignees.map((a: { id: string }) => a.id)).toEqual([owner, id]);
    const read = async () => (await (await ctx.request.get(t)).json()).data;
    const move = async (status: string, request = ctx.request) => {
      const response = await request.post(t + "/move", {
        headers,
        data: { status, version: (await read()).version },
      });
      expect(response.status()).toBe(200);
      expect((await read()).status).toBe(status);
    };
    for (const status of [
      "IN_PROGRESS",
      "TODO",
      "IN_PROGRESS",
      "PENDING_REVIEW",
      "IN_PROGRESS",
      "PENDING_REVIEW",
      "TODO",
    ])
      await move(status);
    const contract = {
      title: "Task bonus",
      deadline: new Date(Date.now() + 86400000).toISOString(),
      perTask: true,
      amountToman: 100,
      tasks: [{ id: task.id, version: (await read()).version }],
    };
    expect(
      (await ctx.request.post(p + "/rewards", { headers, data: contract })).status(),
    ).toBe(403);
    expect(
      (await ctx.request.post(t + "/reward", { headers, data: contract })).status(),
    ).toBe(200);
    const data = {
      action: "allocate",
      rewardId: (await read()).rewardId,
      taskId: task.id,
      amount: 200,
      version: 1,
    };
    expect(
      (await ctx.request.patch(p + "/rewards/ledger", { headers, data })).status(),
    ).toBe(200);
    expect(
      (await ctx.request.patch(p + "/rewards/ledger", { headers, data })).status(),
    ).toBe(409);
    expect((await ctx.request.delete(p, { headers })).status()).toBe(403);
    expect((await ctx.request.delete(p + "?permanent=true", { headers })).status()).toBe(
      403,
    );
    const remove = async () =>
      ctx.request.delete(t + "?permanent=true", {
        headers,
        data: { version: (await read()).version },
      });
    expect((await remove()).status()).toBe(403);
    const roleUrl = p + "/members/" + id;
    const setRole = async (role: string) => {
      expect(
        (await page.request.patch(roleUrl, { headers, data: { role } })).status(),
      ).toBe(200);
    };
    const tryMove = async (status: string, request = ctx.request) =>
      (
        await request.post(t + "/move", {
          headers,
          data: { status, version: (await read()).version },
        })
      ).status();
    expect(await tryMove("COMPLETE", page.request)).toBe(409);
    await move("PENDING_REVIEW");
    expect(await tryMove("DONE", page.request)).toBe(409);
    for (const stage of ["PENDING_REVIEW", "COMPLETE"]) {
      for (const role of ["MEMBER", "ADMIN", "VIEWER"]) {
        await setRole(role);
        const current = await read();
        expect(current.permissions.canApprove).toBe(false);
        if (stage === "PENDING_REVIEW") expect(await tryMove("COMPLETE")).toBe(403);
        if (role === "ADMIN")
          expect(
            (
              await ctx.request.patch(roleUrl, { headers, data: { role: "TECH_LEAD" } })
            ).status(),
          ).toBe(403);
        expect(await tryMove("DONE")).toBe(403);
        expect(
          (
            await ctx.request.post(t + "/complete", {
              headers,
              data: { version: current.version },
            })
          ).status(),
        ).toBe(403);
        expect(await read()).toMatchObject({
          status: stage,
          version: current.version,
          completedAt: null,
        });
      }
      await setRole("TECH_LEAD");
      expect((await read()).permissions.canApprove).toBe(true);
      await move(stage === "PENDING_REVIEW" ? "COMPLETE" : "DONE");
    }
    await move("IN_PROGRESS", page.request);
    await setRole("SENIOR_MANAGER");
    await move("PENDING_REVIEW");
    await move("COMPLETE");
    await move("DONE");
    await move("IN_PROGRESS", page.request);
    await setRole("MEMBER");
    expect(
      (
        await ctx.request.delete(t, {
          headers,
          data: { version: (await read()).version },
        })
      ).status(),
    ).toBe(200);
    await pool.query(
      "update project_memberships set role='SENIOR_MANAGER' where project_id=$1 and user_id=$2",
      [project, id],
    );
    expect((await remove()).status()).toBe(200);
    expect((await ctx.request.get(t)).status()).toBe(404);
    expect((await ctx.request.delete(p, { headers })).status()).toBe(200);
    expect((await ctx.request.delete(p + "?permanent=true", { headers })).status()).toBe(
      200,
    );
    expect(
      (await pool.query("select id from projects where id=$1", [project])).rowCount,
    ).toBe(0);
    // Reverse the actors. The ordinary account owns this project and manages
    // the local role of the seeded application administrator.
    const other = await ctx.request.post("/api/projects", {
      headers,
      data: {
        title: "Membership " + temp,
        iconKey: "Rocket",
        colorKey: "orange",
        timeZone: "UTC",
      },
    });
    expect(other.status()).toBe(201);
    otherProject = (await other.json()).data.id;
    const projectUrl = "/api/projects/" + otherProject;
    const membersUrl = projectUrl + "/members";
    const memberUrl = membersUrl + "/" + owner;
    const visibleRole = async (expected: string) => {
      const people = await ctx.request.get(membersUrl);
      expect(people.status()).toBe(200);
      const rows = (await people.json()).data;
      expect(rows).toContainEqual(expect.objectContaining({ id: owner, role: expected }));
      for (const row of rows) expect(row).not.toHaveProperty("isAppAdmin");
      const summary = (await (await ctx.request.get(projectUrl)).json()).data;
      expect(JSON.stringify(summary)).not.toContain("isAppAdmin");
      const personal = (await (await page.request.get(projectUrl)).json()).data;
      expect(personal).toMatchObject({ role: expected, isAppAdmin: true });
    };
    await visibleRole("MEMBER");
    const settings = "/projects/" + otherProject + "/settings";
    const managerPage = await ctx.newPage();
    await managerPage.goto(settings);
    const selector = managerPage.getByRole("combobox", { name: /Role for/ });
    await expect(selector).toBeVisible({ timeout: 15000 });
    await expect(managerPage.getByText("App administrator")).toHaveCount(0);
    await selector.click();
    await managerPage.getByRole("option", { name: "Viewer", exact: true }).click();
    await expect(selector).toContainText("Viewer");
    await visibleRole("VIEWER");
    await page.goto(settings);
    await expect(page.getByText("App administrator", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save project" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: /Role for/ })).toContainText(
      "Viewer",
    );
    const newTask = await page.request.post("/api/tasks", {
      headers,
      data: {
        projectId: otherProject,
        title: "Approval as viewer",
        scheduledDate: "2026-12-16",
        scheduledTimeZone: "UTC",
      },
    });
    expect(newTask.status()).toBe(201);
    const taskUrl = "/api/tasks/" + (await newTask.json()).data.id;
    for (const status of ["PENDING_REVIEW", "COMPLETE", "DONE"]) {
      const before = (await (await page.request.get(taskUrl)).json()).data;
      expect(before.permissions).toMatchObject({
        canApprove: true,
        canDelete: true,
        canTransition: true,
      });
      const moved = await page.request.post(taskUrl + "/move", {
        headers,
        data: { status, version: before.version },
      });
      expect(moved.status()).toBe(200);
    }
    const report = await page.request.get(
      "/api/dashboard/executive?projectId=" + otherProject,
    );
    expect(report.status()).toBe(200);
    const totals = (await report.json()).data;
    expect(totals.workload.length).toBeGreaterThan(0);
    expect(totals.members.length).toBeGreaterThan(0);
    expect(totals.activity.items.length).toBeGreaterThan(0);
    for (const role of ["TECH_LEAD", "ADMIN", "SENIOR_MANAGER", "MEMBER"]) {
      expect(
        (await ctx.request.patch(memberUrl, { headers, data: { role } })).status(),
      ).toBe(200);
      await visibleRole(role);
    }
    await page.goto("/projects");
    await managerPage.close();
    expect(
      (await page.request.delete(projectUrl + "?permanent=true", { headers })).status(),
    ).toBe(200);
  } finally {
    if (otherProject)
      await pool.query("delete from projects where id=$1", [otherProject]);
    if (project) await pool.query("delete from projects where id=$1", [project]);
    await ctx.close();
    await admin.auth.admin.deleteUser(id);
    await pool.end();
  }
});
