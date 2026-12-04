import { describe, expect, it } from "vitest";
import { run } from "@/lib/neuroroute/engine";
import {
  createCopilotReport,
  createImpactReport,
  createRealReport,
  createReport,
  reportMarkdown,
  reportText,
} from "@/lib/neuroroute/report";

describe("Result exports", () => {
  it("exports the actual result metrics rather than unrelated fixed claims", () => {
    const result = run("15 + 27");
    const report = createReport(result, "", "2026-12-03T04:18:00.000Z");
    expect(report.answer).toBe(result.answer);
    expect(report.summary.estimatedLatencyMs).toBe(result.latencyMs);
    expect(report.summary.estimatedCostUsd).toBe(result.costUsd);
    expect(report.summary.tier).toBe("EASY");
    expect(report.stages.flat().length).toBe(result.stages.flat().length);
  });
  it("redacts personal identifiers from exported requests and answers", () => {
    const result = run("What is the capital of France?");
    const report = createReport(
      { ...result, query: "Email jane@company.com", answer: "Contact jane@company.com" },
      "Call +1 555 123 4567",
    );
    expect(report.query).not.toContain("jane@company.com");
    expect(report.answer).not.toContain("jane@company.com");
    expect(reportText(report)).not.toContain("+1 555 123 4567");
    expect(reportMarkdown(report)).toContain("# NeuroRoute");
    expect(reportMarkdown(report)).not.toContain("jane@company.com");
  });
  it("builds measured real-model reports with cost savings", () => {
    const realReport = createRealReport(
      "What is the capital of France? mail@acme.com",
      {
        mode: "adaptive",
        tier: "EASY",
        answer: "Paris",
        confidence: 0.96,
        route: ["retriever", "small"],
        steps: [
          {
            component: "small_llm",
            model: "llama-3.1-8b-instant",
            latencyMs: 120,
            costUsd: 0.00001,
          },
        ],
        escalations: 0,
        costUsd: 0.00001,
        latencyMs: 120,
        llmCalls: 1,
        stopReason: "confident",
        why: "EASY request",
        measured: true,
      },
      {
        mode: "fixed",
        tier: "EASY",
        answer: "Paris",
        confidence: 0.95,
        route: ["retriever", "large", "verifier"],
        steps: [],
        escalations: 0,
        costUsd: 0.001,
        latencyMs: 1400,
        llmCalls: 2,
        stopReason: "fixed",
        why: "fixed",
        measured: true,
      },
    );
    expect(realReport.query).not.toContain("mail@acme.com");
    expect(realReport.summary.latencySavedMs).toBe(1280);
  });
  it("builds Copilot and Impact reports with 7 pathway decisions and PII masking", () => {
    const copilotRep = createCopilotReport(
      [{ role: "user", content: "Reach me at alice@test.com" }],
      { turns: 1, cost: 0, avg: 10 },
    );
    expect(copilotRep.query).not.toContain("alice@test.com");
    expect(reportMarkdown(copilotRep)).toContain("## 7 Dynamic Pathway Decisions");
    expect(reportText(copilotRep)).toContain("PATHWAY DECISIONS");

    const impactRep = createImpactReport({
      monthlyQueries: 100_000,
      fixedCostPerQuery: 0.002,
      adaptiveCostPerQuery: 0.0005,
      platformCostMonthly: 0,
      fixedMonthly: 200,
      adaptiveMonthly: 50,
      netMonthlySaving: 150,
      netAnnualSaving: 1800,
      savingPct: 0.75,
      breakEvenQueries: null,
      sourceLabel: "simulation",
    });
    expect(impactRep.answer).toContain("Net monthly saving: $150.00");
  });
});
