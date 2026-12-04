import { describe, expect, it } from "vitest";
import { SpendGuard, TtlCache, UsageTracker } from "../lib/neuroroute/usage";

describe("TtlCache", () => {
  it("expires entries and evicts the least recently used", () => {
    let t = 0;
    const c = new TtlCache<number>(2, 1000, () => t);
    c.set("a", 1);
    c.set("b", 2);
    expect(c.get("a")?.value).toBe(1); // refreshes a
    c.set("c", 3); // evicts b
    expect(c.get("b")).toBeNull();
    expect(c.get("a")?.value).toBe(1);
    t = 2000;
    expect(c.get("a")).toBeNull();
  });
});

describe("SpendGuard", () => {
  it("blocks at the cap and resets on a new UTC day", () => {
    let t = Date.parse("2026-12-03T10:00:00Z");
    const g = new SpendGuard(0.01, () => t);
    expect(g.canSpend()).toBe(true);
    g.add(0.006);
    g.add(0.006);
    expect(g.canSpend()).toBe(false);
    t = Date.parse("2026-12-04T00:00:01Z");
    expect(g.canSpend()).toBe(true);
    expect(g.spentUsd).toBe(0);
  });
  it("ignores invalid amounts", () => {
    const g = new SpendGuard(1);
    g.add(Number.NaN);
    g.add(-5);
    expect(g.spentUsd).toBe(0);
  });
});

describe("UsageTracker", () => {
  it("aggregates counts without storing any text", () => {
    const u = new UsageTracker();
    u.record(
      { tier: "EASY", costUsd: 0.001, latencyMs: 100, escalations: 0, confidence: 0.9 },
      false,
    );
    u.record({ tier: "EASY", costUsd: 0, latencyMs: 0, escalations: 0, confidence: 0.9 }, true);
    u.record(
      { tier: "HARD", costUsd: 0.003, latencyMs: 300, escalations: 1, confidence: 0.3 },
      false,
    );
    const s = u.snapshot();
    expect(s.requests).toBe(3);
    expect(s.cacheHitRate).toBeCloseTo(1 / 3);
    expect(s.escalationRate).toBeCloseTo(1 / 3);
    expect(s.lowConfidenceRate).toBeCloseTo(1 / 3);
    expect(s.tiers).toEqual({ EASY: 2, HARD: 1 });
    expect(s.totalCostUsd).toBeCloseTo(0.004);
    expect(JSON.stringify(s)).not.toMatch(/query|answer/i);
  });
});
