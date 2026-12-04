import { describe, expect, it } from "vitest";
import { projectImpact } from "../lib/neuroroute/impact";

describe("projectImpact", () => {
  it("computes monthly, annual and percentage savings", () => {
    const r = projectImpact({
      monthlyQueries: 1_000_000,
      fixedCostPerQuery: 0.002,
      adaptiveCostPerQuery: 0.0005,
      platformCostMonthly: 100,
    });
    expect(r.fixedMonthly).toBeCloseTo(2000);
    expect(r.adaptiveMonthly).toBeCloseTo(600);
    expect(r.netMonthlySaving).toBeCloseTo(1400);
    expect(r.savingPct).toBeCloseTo(0.7);
    expect(r.netAnnualSaving).toBeCloseTo(16800);
    expect(r.breakEvenQueries).toBe(Math.ceil(100 / 0.0015));
  });
  it("reports a loss when platform cost exceeds savings and no break-even without per-query saving", () => {
    expect(
      projectImpact({
        monthlyQueries: 1000,
        fixedCostPerQuery: 0.001,
        adaptiveCostPerQuery: 0.0009,
        platformCostMonthly: 50,
      }).netMonthlySaving,
    ).toBeLessThan(0);
    expect(
      projectImpact({
        monthlyQueries: 1000,
        fixedCostPerQuery: 0.001,
        adaptiveCostPerQuery: 0.002,
        platformCostMonthly: 0,
      }).breakEvenQueries,
    ).toBeNull();
  });
  it("ignores invalid input", () => {
    const r = projectImpact({
      monthlyQueries: Number.NaN,
      fixedCostPerQuery: -1,
      adaptiveCostPerQuery: 0,
      platformCostMonthly: 0,
    });
    expect(r.netMonthlySaving).toBe(0);
    expect(r.savingPct).toBe(0);
  });
});
