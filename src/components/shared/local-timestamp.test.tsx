import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LocalTimestamp } from "./local-timestamp";

it("hydrates a UTC server timestamp before displaying the browser's locale", async () => {
  const value = "2026-12-16T20:45:00.000Z";
  const timestamp = <LocalTimestamp value={value} />;
  const container = document.createElement("div");
  container.innerHTML = renderToString(timestamp);
  const original = container.querySelector("time");
  expect(original?.textContent).toBe("2026-12-16 20:45 UTC");
  const onRecoverableError = vi.fn();
  const root = await act(async () =>
    hydrateRoot(container, timestamp, { onRecoverableError }),
  );
  try {
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.querySelector("time")).toBe(original);
    expect(original?.dateTime).toBe(value);
    expect(original?.textContent).toBe(
      new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value)),
    );
  } finally {
    await act(async () => root.unmount());
  }
});
