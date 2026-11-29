import { expect, test as base, type Page } from "@playwright/test";

type BrowserErrorAudit = {
  assertClean: () => void;
};

/**
 * Purpose: Monitor a browser page for uncaught runtime and console errors.
 * Inputs: The Playwright page whose browser output should be audited.
 * Output: An assertion handle that reports all captured browser failures together.
 * Side effects: Registers `pageerror` and `console` listeners on the page.
 * Failure behavior: `assertClean` records a soft test failure when any error was captured.
 */
export async function monitorBrowserErrors(page: Page): Promise<BrowserErrorAudit> {
  // Compiling another route in next dev can reload this document mid-mutation.
  // Keep the test document stable while exercising the application network normally.
  await page.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/_next/hmr",
    (socket) => {
      const connection = socket.connectToServer();
      connection.onMessage((message) => {
        if (typeof message === "string") {
          const event = JSON.parse(message) as {
            type?: string;
            errors?: unknown[];
            warnings?: unknown[];
          };
          if (event.type === "built" && !event.errors?.length && !event.warnings?.length)
            return;
          if (
            ["reloadPage", "serverComponentChanges", "addedPage", "removedPage"].includes(
              event.type ?? "",
            )
          )
            return;
        }
        socket.send(message);
      });
    },
  );
  const errors: string[] = [];

  page.on("pageerror", (error) => {
    errors.push(`Uncaught at ${page.url()}: ${error.stack ?? error.message}`);
  });
  page.on("console", (message) => {
    const text = message.text();
    const expectedOfflineFailure =
      text === "Failed to load resource: net::ERR_INTERNET_DISCONNECTED";
    if (message.type() === "error" && !expectedOfflineFailure) {
      errors.push(`Console: ${text}`);
    }
  });

  return {
    assertClean: () => {
      expect
        .soft(errors, "The browser must not report runtime or console errors.")
        .toEqual([]);
    },
  };
}

/**
 * Purpose: Apply browser-error auditing automatically to every primary E2E page.
 * Inputs: The base Playwright page fixture and the downstream test callback.
 * Output: The project-standard Playwright test fixture.
 * Side effects: Captures browser errors for the lifetime of each test and asserts afterward.
 * Failure behavior: Browser errors fail the owning test without hiding its primary assertion.
 */
export const test = base.extend<{ browserErrorAudit: void }>({
  browserErrorAudit: [
    async ({ page }, use) => {
      const audit = await monitorBrowserErrors(page);
      await use();
      audit.assertClean();
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
