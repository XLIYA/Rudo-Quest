import { canManageRole, canApproveProjectTask } from "@/lib/project-roles";
import { projectRoles } from "@/types/domain";
import { describe, expect, it } from "vitest";
import { hasProjectRole, toggleCompletionState } from "./project-policy";

describe("project permissions", () => {
  it("only lets the three designated roles approve, without granting tech leads settings access", () => {
    expect(projectRoles.filter(canApproveProjectTask).sort()).toEqual([
      "OWNER",
      "SENIOR_MANAGER",
      "TECH_LEAD",
    ]);
    expect(
      projectRoles.filter((role) => canManageRole(role, "TECH_LEAD")).sort(),
    ).toEqual(["OWNER", "SENIOR_MANAGER"]);
    expect(hasProjectRole("TECH_LEAD", "ADMIN")).toBe(false);
  });
  it("ranks roles according to the permission matrix", () => {
    expect(hasProjectRole("OWNER", "ADMIN")).toBe(true);
    expect(hasProjectRole("ADMIN", "MEMBER")).toBe(true);
    expect(hasProjectRole("MEMBER", "ADMIN")).toBe(false);
    expect(hasProjectRole("VIEWER", "MEMBER")).toBe(false);
  });
});

describe("task transitions", () => {
  it("completes active tasks and stores previous status", () => {
    const next = toggleCompletionState(
      "IN_PROGRESS",
      null,
      new Date("2026-07-07T00:00:00Z"),
    );
    expect(next.status).toBe("DONE");
    expect(next.previousStatus).toBe("IN_PROGRESS");
    expect(next.completedAt).toBeInstanceOf(Date);
  });

  it("reopens completed tasks to previous non-done status", () => {
    const next = toggleCompletionState("DONE", "TODO", new Date("2026-07-07T00:00:00Z"));
    expect(next.status).toBe("TODO");
    expect(next.previousStatus).toBeNull();
    expect(next.completedAt).toBeNull();
  });
});
