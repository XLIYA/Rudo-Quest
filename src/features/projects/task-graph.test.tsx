import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { TaskGraph } from "./task-graph";
import type { TaskDto } from "@/types/domain";
it("shows assignee links, zooms and opens the selected task from the keyboard", async () => {
  const row = {
    id: "t",
    title: "Audit credits",
    priority: "HIGH",
    status: "IN_PROGRESS",
    assignee: { id: "a", displayName: "Ada" },
  } as TaskDto;
  const open = vi.fn(),
    user = userEvent.setup();
  render(<TaskGraph tasks={[row]} onOpen={open} />);
  expect(screen.getByText("Ada")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Zoom in" }));
  expect(
    screen
      .getByRole("group", { name: "Project, assignees and tasks" })
      .firstElementChild?.getAttribute("transform"),
  ).toContain("1.25");
  screen.getByRole("button", { name: "Open Audit credits" }).focus();
  await user.keyboard("{Enter}");
  expect(open).toHaveBeenCalledWith(row);
});
