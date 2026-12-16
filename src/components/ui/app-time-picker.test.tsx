import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppTimePicker } from "./app-time-picker";
import { AppTimeZoneInput } from "./app-time-zone-input";

it("preserves exact minutes, discards dismissed drafts and resets to the default", async () => {
  const changed = vi.fn();
  const user = userEvent.setup();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  render(
    <AppTimePicker
      label="Reminder"
      value="00:37:00"
      allowEmpty
      emptyLabel="Default"
      onValueChange={changed}
    />,
  );
  const trigger = screen.getByRole("button", { name: "Reminder" });
  expect(trigger).toHaveTextContent("00:37");
  await user.click(trigger);
  const minute = () => screen.getByRole("combobox", { name: "Minute" });
  minute().focus();
  await user.keyboard("{Enter}{End}{Enter}");
  expect(minute()).toHaveTextContent("59");
  await user.keyboard("{Escape}");
  expect(changed).not.toHaveBeenCalled();
  await user.click(trigger);
  expect(minute()).toHaveTextContent("37");
  await user.click(screen.getByRole("button", { name: "Set time" }));
  expect(changed).toHaveBeenCalledWith("00:37");
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "Default" }));
  expect(changed).toHaveBeenLastCalledWith(null);
});

it("opens zone suggestions on demand, cancels searches and commits only a selected zone", async () => {
  const user = userEvent.setup();
  const changed = vi.fn();
  render(<AppTimeZoneInput value="UTC" onValueChange={changed} />);
  const field = screen.getByRole("combobox", { name: "Timezone" });
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  await user.type(field, "invalid place");
  await user.keyboard("{Escape}");
  expect(field).toHaveValue("UTC");
  expect(changed).not.toHaveBeenCalled();
  await user.type(field, "tehran");
  await user.keyboard("{Enter}");
  expect(changed).toHaveBeenCalledWith("Asia/Tehran");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});
