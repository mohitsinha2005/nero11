import { describe, expect, it } from "vitest";
import { DEFAULT_TIER_TARGETS, PolicyOptimizer } from "@/lib/neuroroute/optimizer";

describe("PolicyOptimizer", () => {
  it("tightens target on negative feedback and relaxes on positive feedback within safe bounds", () => {
    const opt = new PolicyOptimizer();
    const initial = opt.snapshot().targets.MODERATE;
    expect(initial).toBe(DEFAULT_TIER_TARGETS.MODERATE);

    const tightened = opt.recordFeedback("MODERATE", false);
    expect(tightened.targets.MODERATE).toBeGreaterThan(initial);
    expect(tightened.needsDepthCounts.MODERATE).toBe(1);

    const relaxed = opt.recordFeedback("MODERATE", true);
    expect(relaxed.targets.MODERATE).toBeLessThan(tightened.targets.MODERATE);
    expect(relaxed.helpfulCounts.MODERATE).toBe(1);

    const reset = opt.reset();
    expect(reset.targets.MODERATE).toBe(DEFAULT_TIER_TARGETS.MODERATE);
    expect(reset.events).toHaveLength(0);
  });
});
