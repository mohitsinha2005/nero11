/// <reference types="node" />
/**
 * Real-model benchmark: adaptive router vs fixed heavy pipeline on data/real-eval.json.
 *   GROQ_API_KEY=... bun run bench:real        (optional: REQUEST_DELAY_MS=1500, GROQ_BASE_URL=...)
 * Writes public/real-benchmark.json (shown on /real) and docs/real-benchmark.md. All numbers are measured.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  REAL_MODELS,
  isCorrect,
  runAdaptive,
  runFixed,
  type RealConfig,
  type RealResult,
} from "../src/lib/neuroroute/real";

interface Item {
  id: string;
  query: string;
  gold: string;
  category: string;
}
const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const env = (k: string) =>
  (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env[
    k
  ];

const apiKey = env("GROQ_API_KEY");
if (!apiKey) {
  console.error("Set GROQ_API_KEY (free at console.groq.com) and run again.");
  throw new Error("GROQ_API_KEY missing");
}
const baseUrl = env("GROQ_BASE_URL");
const cfg: RealConfig = baseUrl ? { apiKey, baseUrl } : { apiKey };
const delay = Number(env("REQUEST_DELAY_MS") ?? "1500");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const items = JSON.parse(readFileSync(root("data/real-eval.json"), "utf-8")) as Item[];
type Row = {
  id: string;
  category: string;
  correct: boolean;
  latencyMs: number;
  costUsd: number;
  llmCalls: number;
  route: string;
  escalations: number;
  error: boolean;
};
const rows: Record<"adaptive" | "fixed", Row[]> = { adaptive: [], fixed: [] };

for (const [i, it] of items.entries()) {
  for (const mode of ["adaptive", "fixed"] as const) {
    let r: RealResult | null = null;
    try {
      r = mode === "adaptive" ? await runAdaptive(it.query, cfg) : await runFixed(it.query, cfg);
    } catch (e) {
      console.error(`  ${mode} ${it.id} failed: ${e instanceof Error ? e.message : "error"}`);
    }
    rows[mode].push({
      id: it.id,
      category: it.category,
      error: r === null,
      correct: r ? isCorrect(r.answer, it.gold) : false,
      latencyMs: r?.latencyMs ?? 0,
      costUsd: r?.costUsd ?? 0,
      llmCalls: r?.llmCalls ?? 0,
      route: r?.route.join(">") ?? "error",
      escalations: r?.escalations ?? 0,
    });
    await sleep(delay);
  }
  console.log(`${i + 1}/${items.length}`);
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const p95 = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(0.95 * s.length))] ?? 0;
};
function summarize(rs: Row[]) {
  const ok = rs.filter((r) => !r.error);
  return {
    n: rs.length,
    accuracy: avg(rs.map((r) => (r.correct ? 1 : 0))),
    errors: rs.length - ok.length,
    avgLatencyMs: avg(ok.map((r) => r.latencyMs)),
    p95LatencyMs: p95(ok.map((r) => r.latencyMs)),
    avgCostUsd: avg(ok.map((r) => r.costUsd)),
    avgLlmCalls: avg(ok.map((r) => r.llmCalls)),
  };
}
const adaptive = summarize(rows.adaptive);
const fixed = summarize(rows.fixed);
const byCategory = Object.fromEntries(
  [...new Set(items.map((i) => i.category))].map((c) => [
    c,
    {
      adaptive: avg(rows.adaptive.filter((r) => r.category === c).map((r) => (r.correct ? 1 : 0))),
      fixed: avg(rows.fixed.filter((r) => r.category === c).map((r) => (r.correct ? 1 : 0))),
    },
  ]),
);
const routes: Record<string, number> = {};
for (const r of rows.adaptive) routes[r.route] = (routes[r.route] ?? 0) + 1;
const out = {
  measured: true,
  date: new Date().toISOString().slice(0, 10),
  n: items.length,
  models: { small: REAL_MODELS.small.id, large: REAL_MODELS.large.id },
  systems: { adaptive, fixed },
  costSaving: fixed.avgCostUsd ? 1 - adaptive.avgCostUsd / fixed.avgCostUsd : 0,
  latencySaving: fixed.avgLatencyMs ? 1 - adaptive.avgLatencyMs / fixed.avgLatencyMs : 0,
  escalationRate: avg(rows.adaptive.map((r) => (r.escalations > 0 ? 1 : 0))),
  byCategory,
  routes,
};
mkdirSync(root("public"), { recursive: true });
mkdirSync(root("docs"), { recursive: true });
writeFileSync(root("public/real-benchmark.json"), JSON.stringify(out, null, 2));
const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
const md = [
  "# Real-model benchmark (measured)",
  "",
  `Date ${out.date} · ${out.n} queries · models ${out.models.small} / ${out.models.large}`,
  "",
  "| System | Accuracy | Avg latency | p95 latency | Avg cost / query | Avg LLM calls | Errors |",
  "|---|---|---|---|---|---|---|",
  ...(["adaptive", "fixed"] as const).map((k) => {
    const s = out.systems[k];
    return `| ${k} | ${pc(s.accuracy)} | ${Math.round(s.avgLatencyMs)} ms | ${Math.round(s.p95LatencyMs)} ms | $${s.avgCostUsd.toFixed(6)} | ${s.avgLlmCalls.toFixed(2)} | ${s.errors} |`;
  }),
  "",
  `Cost saving vs fixed: **${pc(out.costSaving)}** · latency saving: **${pc(out.latencySaving)}** · escalation rate: ${pc(out.escalationRate)}`,
  "",
  "Accuracy by category:",
  "",
  "| Category | Adaptive | Fixed |",
  "|---|---|---|",
  ...Object.entries(byCategory).map(([c, v]) => `| ${c} | ${pc(v.adaptive)} | ${pc(v.fixed)} |`),
  "",
  "Adaptive routes taken:",
  "",
  ...Object.entries(routes).map(([r, n]) => `- ${r}: ${n}`),
].join("\n");
writeFileSync(root("docs/real-benchmark.md"), md);
console.log(`\n${md}`);
