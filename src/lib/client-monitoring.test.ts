import { afterEach, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ init: vi.fn(), captureRouterTransitionStart: vi.fn() }));
vi.mock("@sentry/nextjs", () => sdk);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.resetModules();
});

it("leaves monitoring unloaded without a public DSN", async () => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
  const { clientMonitoring } = await import("./client-monitoring");
  expect(clientMonitoring).toBeUndefined();
  expect(sdk.init).not.toHaveBeenCalled();
});

it("initializes monitoring once and forwards transitions while the SDK loads", async () => {
  const dsn = "https://public@example.org/1";
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", dsn);
  const { onRouterTransitionStart } = await import("../../instrumentation-client");
  onRouterTransitionStart("/dashboard", "push");
  const { clientMonitoring } = await import("./client-monitoring");
  await clientMonitoring;
  expect(sdk.init).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ dsn }));
  expect(sdk.captureRouterTransitionStart).toHaveBeenCalledWith("/dashboard", "push");
});
