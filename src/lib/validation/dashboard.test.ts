import { describe, expect, it } from "vitest";
import { dashboardQuerySchema } from "./dashboard";

describe("dashboardQuerySchema", () => {
  it("accepts an inclusive 32-day dashboard window", () => {
    expect(
      dashboardQuerySchema.safeParse({ from: "2026-07-01", to: "2026-08-01" }).success,
    ).toBe(true);
  });

  it("permits only the supported heatmap projection", () => {
    const range = { from: "2026-07-01", to: "2026-07-07" };
    expect(dashboardQuerySchema.parse({ ...range, view: "heatmap" }).view).toBe(
      "heatmap",
    );
    expect(dashboardQuerySchema.safeParse({ ...range, view: "unknown" }).success).toBe(
      false,
    );
  });

  it("rejects reversed dashboard windows", () => {
    const result = dashboardQuerySchema.safeParse({
      from: "2026-07-02",
      to: "2026-07-01",
    });

    expect(result.success).toBe(false);
  });

  it("rejects dashboard windows longer than 32 calendar days", () => {
    const result = dashboardQuerySchema.safeParse({
      from: "2026-07-01",
      to: "2026-08-02",
    });

    expect(result.success).toBe(false);
  });
});
