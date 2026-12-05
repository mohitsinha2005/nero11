import type { InferenceResult } from "./engine";
import type { RealResult } from "./real";
import { scanInput } from "./security";

const clean = (text: string) => scanInput(text, 100_000).clean;
export function createReport(
  result: InferenceResult,
  liveAnswer = "",
  createdAt = new Date().toISOString(),
) {
  const latencySavedMs = Math.max(0, result.baseline.latencyMs - result.latencyMs);
  const costSavedUsd = Math.max(0, result.baseline.costUsd - result.costUsd);
  return {
    title: "NeuroRoute — Result report",
    createdAt,
    disclosure:
      "Local deterministic routing simulation. Latency, cost, and confidence are heuristic estimates, not measured hosted-model performance or factual accuracy. Personal identifiers are redacted. Live data is included only when a lookup succeeded.",
    query: clean(result.query),
    answer: clean(result.answer),
    liveAnswer: clean(liveAnswer),
    summary: {
      tier: result.assessment.tier,
      estimatedLatencyMs: result.latencyMs,
      estimatedCostUsd: result.costUsd,
      heuristicConfidence: result.confidence,
      escalations: result.escalations,
      cacheHit: result.cacheHit,
      latencySavedMs: Math.round(latencySavedMs * 10) / 10,
      costSavedUsd: Math.round(costSavedUsd * 1e6) / 1e6,
      stopReason: clean(result.stopReason),
    },
    assessment: result.assessment,
    checks: result.checks,
    stages: result.stages.map((stage) =>
      stage.map((node) => ({ ...node, output: clean(node.output) })),
    ),
    fixedBaseline: result.baseline,
  };
}

export function createRealReport(
  query: string,
  adaptive: RealResult,
  fixed: RealResult | null = null,
  createdAt = new Date().toISOString(),
): ResultReport {
  const baseline = fixed
    ? { latencyMs: fixed.latencyMs, costUsd: fixed.costUsd }
    : { latencyMs: adaptive.latencyMs, costUsd: adaptive.costUsd };
  return {
    title: "NeuroRoute — Measured Real-Model Report",
    createdAt,
    disclosure:
      "Measured from real Groq API responses. Latency, token usage, and USD cost reflect actual HTTP calls; personal identifiers were masked before sending.",
    query: clean(query),
    answer: clean(adaptive.answer),
    liveAnswer: "",
    summary: {
      tier: adaptive.tier,
      estimatedLatencyMs: adaptive.latencyMs,
      estimatedCostUsd: adaptive.costUsd,
      heuristicConfidence: adaptive.confidence,
      escalations: adaptive.escalations,
      cacheHit: false,
      latencySavedMs: Math.max(0, Math.round((baseline.latencyMs - adaptive.latencyMs) * 10) / 10),
      costSavedUsd: Math.max(0, Math.round((baseline.costUsd - adaptive.costUsd) * 1e6) / 1e6),
      stopReason: clean(`${adaptive.stopReason} (${adaptive.why})`),
    },
    assessment: {
      tier: adaptive.tier,
      complexity: 0,
      domainRisk: 0,
      retrievalIntent: 0,
      reasoningHits: 0,
      domains: [],
      needsRetrieval: adaptive.route.includes("retriever"),
      needsMath: adaptive.route.includes("calculator"),
      needsCode: false,
      needsVision: false,
      needsAudio: false,
      liveTool: null,
      injection: adaptive.stopReason === "blocked",
      budgetMs: adaptive.latencyMs,
      budgetUsd: adaptive.costUsd,
      confidenceTarget: adaptive.confidence,
    },
    checks: [
      {
        model: adaptive.route.join(" -> "),
        confidence: adaptive.confidence,
        threshold: adaptive.confidence,
        passed: adaptive.stopReason !== "blocked",
      },
    ],
    stages: [
      adaptive.steps.map((s, idx) => ({
        id: `${s.component}-${idx}`,
        kind: "model" as const,
        label: s.model ? `${s.component} (${s.model})` : s.component,
        latencyMs: s.latencyMs,
        costUsd: s.costUsd,
        stage: idx,
        startMs: 0,
        output: clean(s.note ?? `confidence ${s.confidence ?? adaptive.confidence}`),
      })),
    ],
    fixedBaseline: baseline,
  };
}

export interface CopilotReportMessage {
  role: "user" | "assistant";
  content: string;
  meta?: {
    tier: string;
    route: string[];
    latencyMs: number;
    costUsd: number;
    escalations: number;
    why: string;
    stopReason: string;
    confidence: number;
    engine: "cloud" | "local";
  };
}

export function createCopilotReport(
  messages: CopilotReportMessage[],
  totals: { turns: number; cost: number; avg: number },
  createdAt = new Date().toISOString(),
): ResultReport {
  const safe = messages.map((m) => ({ ...m, content: clean(m.content) }));
  const lastMeta = [...safe].reverse().find((m) => m.meta)?.meta;
  const userTurns = safe.filter((m) => m.role === "user").map((m) => m.content);
  const transcript = safe
    .map((m) => `${m.role === "user" ? "User" : "Neuro Copilot"}: ${m.content}`)
    .join("\n\n");
  const stages = safe
    .filter((m) => m.role === "assistant" && m.meta)
    .map((m, idx) => {
      const meta = m.meta!;
      return [
        {
          id: `copilot-turn-${idx}`,
          kind: "model" as const,
          label: `${meta.engine.toUpperCase()} · ${meta.tier} (${meta.route.join(" -> ")})`,
          latencyMs: Math.round(meta.latencyMs),
          costUsd: meta.costUsd,
          stage: idx,
          startMs: 0,
          output: clean(meta.why),
        },
      ];
    });
  return {
    title: "NeuroRoute — Neuro Copilot Session Report",
    createdAt,
    disclosure:
      "Transcript exported from Neuro Copilot. All PII and secrets are redacted before saving. Local mode uses deterministic routing, built-in KB, and free public APIs; Cloud mode uses Groq metrics when configured.",
    query: userTurns.join(" | ") || "(empty session)",
    answer: transcript || "(no messages)",
    liveAnswer: "",
    summary: {
      tier: (lastMeta?.tier as ResultReport["summary"]["tier"]) ?? "EASY",
      estimatedLatencyMs: Math.round(totals.avg),
      estimatedCostUsd: totals.cost,
      heuristicConfidence: lastMeta?.confidence ?? 0.9,
      escalations: safe.reduce((sum, m) => sum + (m.meta?.escalations ?? 0), 0),
      cacheHit: false,
      latencySavedMs: 0,
      costSavedUsd: 0,
      stopReason: lastMeta ? clean(lastMeta.stopReason) : `Completed ${totals.turns} turn(s)`,
    },
    assessment: {
      tier: (lastMeta?.tier as ResultReport["summary"]["tier"]) ?? "EASY",
      complexity: 0,
      domainRisk: 0,
      retrievalIntent: 0,
      reasoningHits: 0,
      domains: [],
      needsRetrieval: true,
      needsMath: false,
      needsCode: false,
      needsVision: false,
      needsAudio: true,
      liveTool: null,
      injection: false,
      budgetMs: 2500,
      budgetUsd: 0.01,
      confidenceTarget: 0.78,
    },
    checks: safe
      .filter((m) => m.meta)
      .map((m, i) => ({
        model: `Turn ${i + 1} (${m.meta!.route.join(" -> ")})`,
        confidence: m.meta!.confidence,
        threshold: 0.75,
        passed: m.meta!.confidence >= 0.75,
      })),
    stages,
    fixedBaseline: { latencyMs: Math.round(totals.avg), costUsd: totals.cost },
  };
}

export function createImpactReport(
  params: {
    monthlyQueries: number;
    fixedCostPerQuery: number;
    adaptiveCostPerQuery: number;
    platformCostMonthly: number;
    fixedMonthly: number;
    adaptiveMonthly: number;
    netMonthlySaving: number;
    netAnnualSaving: number;
    savingPct: number;
    breakEvenQueries: number | null;
    sourceLabel: string;
  },
  createdAt = new Date().toISOString(),
): ResultReport {
  return {
    title: "NeuroRoute — Cost & ROI Impact Projection",
    createdAt,
    disclosure: `Projection computed from ${params.sourceLabel} per-query unit costs across ${params.monthlyQueries.toLocaleString()} queries/month.`,
    query: `Monthly volume: ${params.monthlyQueries.toLocaleString()} queries | Fixed: $${params.fixedCostPerQuery}/query | Adaptive: $${params.adaptiveCostPerQuery}/query | Platform: $${params.platformCostMonthly}/mo`,
    answer: `Projected fixed cost: $${params.fixedMonthly.toFixed(2)}/mo. Projected adaptive cost: $${params.adaptiveMonthly.toFixed(2)}/mo. Net monthly saving: $${params.netMonthlySaving.toFixed(2)} (${(params.savingPct * 100).toFixed(1)}%). Net annual saving: $${params.netAnnualSaving.toFixed(2)}. Break-even volume: ${params.breakEvenQueries !== null ? `${params.breakEvenQueries.toLocaleString()} queries/mo` : "N/A"}.`,
    liveAnswer: "",
    summary: {
      tier: "MODERATE",
      estimatedLatencyMs: 0,
      estimatedCostUsd: params.adaptiveMonthly,
      heuristicConfidence: 1,
      escalations: 0,
      cacheHit: false,
      latencySavedMs: 0,
      costSavedUsd: Math.max(0, Math.round(params.netMonthlySaving * 1e6) / 1e6),
      stopReason: `ROI projection (${params.sourceLabel})`,
    },
    assessment: {
      tier: "MODERATE",
      complexity: 0,
      domainRisk: 0,
      retrievalIntent: 0,
      reasoningHits: 0,
      domains: [],
      needsRetrieval: false,
      needsMath: true,
      needsCode: false,
      needsVision: false,
      needsAudio: false,
      liveTool: null,
      injection: false,
      budgetMs: 0,
      budgetUsd: params.adaptiveMonthly,
      confidenceTarget: 1,
    },
    checks: [],
    stages: [
      [
        {
          id: "roi-fixed",
          kind: "model",
          label: "Fixed Heavy Pipeline (Monthly)",
          latencyMs: 0,
          costUsd: params.fixedMonthly,
          stage: 0,
          startMs: 0,
          output: `${params.monthlyQueries.toLocaleString()} × $${params.fixedCostPerQuery.toFixed(6)}`,
        },
        {
          id: "roi-adaptive",
          kind: "policy",
          label: "NeuroRoute Adaptive + Platform (Monthly)",
          latencyMs: 0,
          costUsd: params.adaptiveMonthly,
          stage: 0,
          startMs: 0,
          output: `Net saving $${params.netMonthlySaving.toFixed(2)}/mo · Annual $${params.netAnnualSaving.toFixed(2)}/yr`,
        },
      ],
    ],
    fixedBaseline: { latencyMs: 0, costUsd: params.fixedMonthly },
  };
}

export type ResultReport = ReturnType<typeof createReport>;

function pathwayDecisionRows(report: ResultReport): [string, string][] {
  const a = report.assessment;
  const nodes = report.stages.flat();
  const models =
    nodes
      .filter((n) => n.kind === "model" || n.kind === "challenger")
      .map((n) => n.label)
      .join(" -> ") || "Cached / Tool-only";
  const tools =
    [a.needsMath && "Math", a.needsCode && "Code", a.liveTool && `API:${a.liveTool}`]
      .filter(Boolean)
      .join(", ") || "None";
  const verifier = nodes.some((n) => n.kind === "verifier") ? "YES (Active)" : "NO";
  return [
    ["1. Model(s)", models],
    ["2. Retrieval", a.needsRetrieval ? "YES (RAG)" : "NO (Skipped)"],
    ["3. Vision / Audio", a.needsVision ? "Vision" : a.needsAudio ? "Audio" : "None"],
    ["4. External tools", tools],
    ["5. Verifier", verifier],
    ["6. Budget cap", `${a.budgetMs} ms · $${a.budgetUsd}`],
    ["7. Stop rule", report.summary.stopReason],
  ];
}

export function reportMarkdown(report: ResultReport): string {
  const s = report.summary;
  const decisions = pathwayDecisionRows(report);
  const lines = [
    `# ${report.title}`,
    `**Generated:** ${report.createdAt}`,
    "",
    "## Results Summary",
    `| Metric | Value |`,
    `|---|---|`,
    `| Tier | \`${s.tier}\` |`,
    `| Latency | ${s.estimatedLatencyMs} ms (saved ${s.latencySavedMs} ms vs fixed) |`,
    `| Cost | $${s.estimatedCostUsd.toFixed(5)} (saved $${s.costSavedUsd.toFixed(5)} vs fixed) |`,
    `| Confidence | ${(s.heuristicConfidence * 100).toFixed(1)}% |`,
    `| Escalations | ${s.escalations} |`,
    `| Cache Hit | ${s.cacheHit ? "Yes" : "No"} |`,
    `| Stop Reason | ${s.stopReason} |`,
    "",
    "## 7 Dynamic Pathway Decisions",
    "| Decision | Outcome |",
    "|---|---|",
    ...decisions.map(([k, v]) => `| ${k} | ${v} |`),
    "",
    "## Request (Sanitized)",
    "```text",
    report.query,
    "```",
    "",
    "## Answer",
    report.answer,
  ];
  if (report.liveAnswer) {
    lines.push("", "## Live External Data", report.liveAnswer);
  }
  lines.push("", "## Execution Graph");
  report.stages.forEach((stage, index) => {
    lines.push(`### Stage ${index + 1}${stage.length > 1 ? " (parallel)" : ""}`);
    stage.forEach((node) => {
      lines.push(
        `- **${node.label}** (${node.latencyMs} ms, $${node.costUsd.toFixed(5)}): ${node.output}`,
      );
    });
  });
  lines.push("", "## Confidence Checks");
  report.checks.forEach((check) => {
    lines.push(
      `- **${check.model}**: ${(check.confidence * 100).toFixed(1)}% / ${(check.threshold * 100).toFixed(1)}% target (${check.passed ? "PASS" : "ESCALATE"})`,
    );
  });
  lines.push(
    "",
    "---",
    `*${report.disclosure}*`,
    "",
    "*Copyright (c) 2026 Mohit (mohitsinha2005) — Evaluation Only (see LICENSE).*",
  );
  return lines.join("\n");
}

export function reportText(report: ResultReport): string {
  const s = report.summary;
  const decisions = pathwayDecisionRows(report);
  return [
    report.title,
    `Generated: ${report.createdAt}`,
    "",
    "RESULTS SUMMARY",
    `Tier: ${s.tier}`,
    `Estimated latency: ${s.estimatedLatencyMs} ms (saved ${s.latencySavedMs} ms vs fixed)`,
    `Estimated cost: $${s.estimatedCostUsd.toFixed(5)} (saved $${s.costSavedUsd.toFixed(5)} vs fixed)`,
    `Heuristic confidence: ${(s.heuristicConfidence * 100).toFixed(1)}%`,
    `Escalations: ${s.escalations}`,
    `Cache hit: ${s.cacheHit ? "Yes" : "No"}`,
    s.stopReason,
    "",
    "PATHWAY DECISIONS",
    ...decisions.map(([k, v]) => `${k}: ${v}`),
    "",
    "REQUEST",
    report.query,
    "",
    "ANSWER",
    report.answer,
    ...(report.liveAnswer ? ["", "LIVE DATA", report.liveAnswer] : []),
    "",
    "EXECUTION GRAPH",
    ...report.stages.flatMap((stage, index) => [
      `Stage ${index + 1}${stage.length > 1 ? " (parallel)" : ""}`,
      ...stage.map(
        (node) =>
          `  ${node.label} | ${node.latencyMs} ms | $${node.costUsd.toFixed(5)}\n  ${node.output}`,
      ),
    ]),
    "",
    "CONFIDENCE CHECKS",
    ...report.checks.map(
      (check) =>
        `${check.model}: ${(check.confidence * 100).toFixed(1)}% / ${(check.threshold * 100).toFixed(1)}% target — ${check.passed ? "pass" : "escalate"}`,
    ),
    "",
    "DISCLOSURE",
    report.disclosure,
  ].join("\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function deliverReport(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "NeuroRoute report" });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}
