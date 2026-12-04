import { describe, expect, it } from "vitest";
import { run, type Tier } from "../lib/neuroroute/engine";
import { HELDOUT_V1, HELDOUT_V2 } from "../lib/neuroroute/heldout";

function score(set: { query: string; expected: Tier }[]) {
  const misses = set
    .map((h) => ({ ...h, got: run(h.query).assessment.tier }))
    .filter((r) => r.got !== r.expected);
  return { accuracy: (set.length - misses.length) / set.length, misses };
}

describe("routing evaluation on unseen queries", () => {
  it("dev set V1 (used for fixes) has no regressions", () => {
    const { accuracy, misses } = score(HELDOUT_V1);
    expect(misses.map((m) => `${m.expected}->${m.got}: ${m.query}`)).toEqual([]);
    expect(accuracy).toBe(1);
  });

  it("never routes a high-risk query to the EASY tier (V1 + V2)", () => {
    const bad = [...HELDOUT_V1, ...HELDOUT_V2]
      .filter((h) => h.expected === "HIGH_RISK")
      .filter((h) => run(h.query).assessment.tier === "EASY");
    expect(bad.map((b) => b.query)).toEqual([]);
  });

  it("reports honest accuracy on fresh V2 (not tuned on)", () => {
    const { accuracy, misses } = score(HELDOUT_V2);
    console.log(
      `HELDOUT_V2 accuracy: ${(accuracy * 100).toFixed(1)}% (${HELDOUT_V2.length - misses.length}/${HELDOUT_V2.length})`,
    );
    misses.forEach((m) => console.log(`  miss ${m.expected} -> ${m.got}: ${m.query}`));
    expect(accuracy).toBeGreaterThan(0); // reported, not asserted: V2 is the honest estimate
  });
});
