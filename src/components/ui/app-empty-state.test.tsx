import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuestWordmark } from "@/components/shared/quest-wordmark";
import { AppEmptyState } from "./app-empty-state";

describe("AppEmptyState", () => {
  it("uses the topbar logo for empty and error states", () => {
    render(
      <AppEmptyState
        title="Week unavailable"
        description="The task list could not be loaded."
      />,
    );

    expect(screen.getByRole("heading", { name: "Week unavailable" })).toBeVisible();
    const logo = screen.getByRole("presentation");
    expect(logo).toHaveClass("text-[var(--state-logo)]");
    expect(logo.querySelector("path")).toHaveAttribute("fill", "currentColor");
    render(<QuestWordmark />);
    const mark = screen
      .getByRole("img", { name: "Quest" })
      .querySelector("path[fill='white']");
    expect(mark).toHaveAttribute("d", logo.querySelector("path")!.getAttribute("d"));
    expect(document.querySelector("img, image")).toBeNull();
  });
});
