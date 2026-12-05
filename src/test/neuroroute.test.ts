import { describe, expect, it } from "vitest";
import {
  BENCHMARK_QUERIES,
  estimate,
  evaluateArithmetic,
  run,
  runBenchmark,
  solveLinear,
  solveQuadratic,
} from "@/lib/neuroroute/engine";

describe("NeuroRoute routing", () => {
  it.each(BENCHMARK_QUERIES)("routes '$query' to $expected", ({ query, expected, modality }) => {
    expect(estimate(query, modality ?? "text").tier).toBe(expected);
  });
  it("easy request uses the small model only", () => {
    const r = run("What is the capital of France?");
    expect(r.stages.flat().map((n) => n.id)).toEqual(["mini"]);
    expect(r.answer).toContain("Paris");
  });
  it("high-risk request uses multiple models plus verification", () => {
    const r = run("Evaluate clinical bleeding risk when co-administering warfarin and aspirin");
    const ids = r.stages.flat().map((n) => n.kind);
    expect(ids).toEqual(
      expect.arrayContaining(["rag", "model", "challenger", "verifier", "policy"]),
    );
  });
  it("repeated query is served from cache at zero cost", () => {
    const cache = new Map();
    run("Who wrote Hamlet?", { cache });
    const r = run("who wrote hamlet", { cache });
    expect(r.cacheHit).toBe(true);
    expect(r.costUsd).toBe(0);
  });
  it("adaptive routing beats the fixed pipeline on latency and cost", () => {
    const b = runBenchmark();
    expect(b.adaptiveAvgMs).toBeLessThan(b.fixedAvgMs);
    expect(b.adaptiveCost).toBeLessThan(b.fixedCost);
  });
  it("low confidence on the mid model escalates to the pro model", () => {
    const r = run(
      "Explain why speculative decoding and FlashAttention lower LLM serving latency on long Kubernetes autoscaled contexts",
    );
    expect(r.escalations).toBe(1);
    expect(r.checks[0]?.passed).toBe(false);
    expect(r.checks.at(-1)?.passed).toBe(true);
  });
  it("math tools", () => {
    expect(evaluateArithmetic("15 + 27")).toBe(42);
    expect(solveQuadratic("3*x**2 - 12*x + 9 = 0")).toEqual([1, 3]);
    expect(solveLinear("Solve 2*x + 7 = 19")).toBe(6);
    expect(run("Solve 2*x + 7 = 19").answer).toContain("x = 6");
  });
  it("strictness raises the confidence target and stays within 0.5–0.99", () => {
    const q = "Explain how Raft consensus ensures leader election safety";
    const base = run(q).assessment.confidenceTarget;
    expect(run(q, { strictness: 0.05 }).assessment.confidenceTarget).toBeCloseTo(
      Math.min(0.99, base + 0.05),
      3,
    );
    expect(run(q, { strictness: 1 }).assessment.confidenceTarget).toBe(0.99);
  });
  it("strictness is part of the cache key", () => {
    const cache = new Map();
    run("Who wrote Hamlet?", { cache });
    expect(run("Who wrote Hamlet?", { cache, strictness: 0.05 }).cacheHit).toBe(false);
  });
  it("routes earthquake, space station, AI model and book requests to their live tools", () => {
    expect(estimate("Any earthquakes in the last day?").liveTool).toBe("earthquakes");
    expect(estimate("Where is the ISS right now?").liveTool).toBe("iss");
    expect(estimate("Most downloaded Hugging Face models for llama").liveTool).toBe("ai_models");
    expect(estimate("Find books about neural networks").liveTool).toBe("books");
    expect(estimate("Book a table for two tonight").liveTool).toBeNull();
    expect(estimate("What is the capital of France?").liveTool).toBeNull();
  });
  it("routes air quality and crypto live tools and custom KB docs", () => {
    expect(estimate("What is the air quality in New Delhi?").liveTool).toBe("air_quality");
    expect(estimate("What is the Bitcoin crypto price today?").liveTool).toBe("crypto");
    const r = run("What is our refund policy SLA?", {
      customDocs: [
        {
          id: "custom-1",
          title: "Refund SLA",
          domain: "custom",
          tags: ["refund", "sla"],
          content: "Enterprise refunds process within 24 hours.",
        },
      ],
    });
    expect(r.answer).toContain("24 hours");
  });
});
