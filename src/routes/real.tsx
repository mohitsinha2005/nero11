import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/neuro/SiteHeader";
import { AmbientBackground } from "@/components/neuro/AmbientBackground";
import { ReportActions } from "@/components/neuro/ReportActions";
import { createRealReport } from "@/lib/neuroroute/report";
import type { RealResult } from "@/lib/neuroroute/real";
import { MAX_INPUT_CHARS, scanInput } from "@/lib/neuroroute/security";

export const Route = createFileRoute("/real")({
  head: () => ({
    meta: [
      { title: "Real models — NeuroRoute" },
      {
        name: "description",
        content:
          "Run the adaptive router and a fixed heavy pipeline on real hosted models and compare measured latency, cost and answers.",
      },
    ],
  }),
  component: RealPage,
});

interface Response2 {
  adaptive: RealResult | null;
  fixed: RealResult | null;
  redactions: { type: string; count: number }[];
  models: { small: string; large: string };
  error?: string;
}
interface BenchSystem {
  n: number;
  accuracy: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  avgCostUsd: number;
  avgLlmCalls: number;
  errors: number;
}
interface Bench {
  date: string;
  n: number;
  models: { small: string; large: string };
  systems: { adaptive: BenchSystem; fixed: BenchSystem };
  costSaving: number;
  latencySaving: number;
  escalationRate: number;
}

const EXAMPLES = [
  "What is the capital of Australia?",
  "Compute 3847 * 29 + 1204.",
  "A train travels 120 km at 60 km/h and then 180 km at 90 km/h. What is its average speed for the whole trip in km/h?",
  "Can I take paracetamol together with ibuprofen?",
];

const usd = (v: number) => `$${v.toFixed(6)}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const card = "rounded-2xl border border-border bg-card p-5";

function Column({ title, r }: { title: string; r: RealResult | null }) {
  if (!r) return null;
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-3 rounded-lg bg-background/60 p-3 text-sm">{r.answer || "(empty)"}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Latency (measured)</dt>
          <dd className="font-mono">{Math.round(r.latencyMs)} ms</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Cost (from tokens)</dt>
          <dd className="font-mono">{usd(r.costUsd)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">LLM calls</dt>
          <dd className="font-mono">{r.llmCalls}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Confidence</dt>
          <dd className="font-mono">{r.confidence.toFixed(2)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Tier</dt>
          <dd className="font-mono">{r.tier}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Stopped because</dt>
          <dd className="font-mono">{r.stopReason}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">Route: {r.route.join(" → ")}</p>
      <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
        {r.steps.map((s, i) => (
          <li key={i} className="font-mono">
            {s.component}
            {s.model ? ` (${s.model})` : ""} · {Math.round(s.latencyMs)} ms · {usd(s.costUsd)}
            {s.note ? ` · ${s.note}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

function RealPage() {
  const [query, setQuery] = useState(EXAMPLES[0] ?? "");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Response2 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [bench, setBench] = useState<Bench | null>(null);

  useEffect(() => {
    fetch("/api/route")
      .then((r) => r.json())
      .then((j: { configured?: boolean }) => setConfigured(Boolean(j.configured)))
      .catch(() => setConfigured(false));
    fetch("/real-benchmark.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Bench | null) => setBench(j))
      .catch(() => setBench(null));
  }, []);

  async function run() {
    const sc = scanInput(query);
    if (sc.blocked) {
      setError(sc.reason ?? "Unsafe request blocked before sending.");
      return;
    }
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch("/api/route", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: sc.clean, mode: "both" }),
      });
      const j = (await res.json()) as Response2;
      if (!res.ok) setError(j.error ?? `Request failed (${res.status})`);
      else setData(j);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const saved =
    data?.adaptive && data.fixed
      ? {
          cost: 1 - data.adaptive.costUsd / Math.max(data.fixed.costUsd, 1e-12),
          latency: 1 - data.adaptive.latencyMs / Math.max(data.fixed.latencyMs, 1e-9),
        }
      : null;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <AmbientBackground />
      <SiteHeader />
      <main className="relative mx-auto max-w-6xl space-y-8 px-5 py-10">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Real models, measured results</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            The same request runs through the adaptive router and a fixed heavy pipeline (retrieve +
            large model + verifier) on hosted Llama models. Latency, tokens and cost on this page
            are measured, not simulated.
          </p>
        </header>

        {configured === false && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm"
            role="status"
          >
            <span>
              Real-model mode is not configured on this server. Set any free tier key (
              <code>GROQ_API_KEY</code>, <code>GEMINI_API_KEY</code>, or{" "}
              <code>OPENROUTER_API_KEY</code>) in <code>.env</code> or Netlify Environment
              Variables to run live hosted models here.
            </span>
            <div className="flex gap-2 font-mono text-xs">
              <Link
                to="/playground"
                className="rounded-full border border-border px-3 py-1.5 hover:border-primary"
              >
                Open Playground →
              </Link>
              <Link
                to="/live"
                className="rounded-full border border-border px-3 py-1.5 hover:border-primary"
              >
                Try Live APIs →
              </Link>
            </div>
          </div>
        )}

        <section className={card}>
          <label htmlFor="q" className="text-sm font-medium">
            Your request
          </label>
          <textarea
            id="q"
            value={query}
            maxLength={MAX_INPUT_CHARS}
            onChange={(e) => setQuery(e.target.value)}
            rows={3}
            className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-sm"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setQuery(ex)}
                className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {ex.length > 36 ? `${ex.slice(0, 36)}…` : ex}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={run}
            disabled={loading || !query.trim() || configured === false}
            className="mt-4 rounded-full bg-gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-glow disabled:opacity-50"
          >
            {loading ? "Running on real models…" : "Run adaptive vs fixed"}
          </button>
          {error && (
            <p className="mt-3 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </section>

        {data && (
          <>
            {data.redactions.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Sensitive data was masked before sending:{" "}
                {data.redactions.map((r) => `${r.type} ×${r.count}`).join(", ")}.
              </p>
            )}
            {saved && (
              <p className="text-sm">
                This request: <strong>{pct(saved.cost)}</strong>{" "}
                {saved.cost >= 0 ? "cheaper" : "more expensive"} and{" "}
                <strong>{pct(saved.latency)}</strong> {saved.latency >= 0 ? "faster" : "slower"}{" "}
                with adaptive routing (single run; see the benchmark below for averages).
              </p>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              <Column title="Adaptive router" r={data.adaptive} />
              <Column title="Fixed heavy pipeline" r={data.fixed} />
            </div>
            {data.adaptive && (
              <div className={card}>
                <ReportActions
                  prebuiltReport={createRealReport(query, data.adaptive, data.fixed)}
                />
              </div>
            )}
          </>
        )}

        <section className={card}>
          <h2 className="text-lg font-semibold">Benchmark on real models</h2>
          {bench ? (
            <div className="mt-3 overflow-x-auto text-sm">
              <p className="text-xs text-muted-foreground">
                {bench.n} queries · {bench.models.small} / {bench.models.large} · {bench.date}
              </p>
              <table className="mt-3 w-full text-left">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-4">System</th>
                    <th className="pr-4">Accuracy</th>
                    <th className="pr-4">Avg latency</th>
                    <th className="pr-4">p95</th>
                    <th className="pr-4">Avg cost</th>
                    <th>LLM calls</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {(["adaptive", "fixed"] as const).map((k) => (
                    <tr key={k}>
                      <td className="py-1 pr-4">{k}</td>
                      <td className="pr-4">{pct(bench.systems[k].accuracy)}</td>
                      <td className="pr-4">{Math.round(bench.systems[k].avgLatencyMs)} ms</td>
                      <td className="pr-4">{Math.round(bench.systems[k].p95LatencyMs)} ms</td>
                      <td className="pr-4">{usd(bench.systems[k].avgCostUsd)}</td>
                      <td>{bench.systems[k].avgLlmCalls.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3">
                Cost saving <strong>{pct(bench.costSaving)}</strong> · latency saving{" "}
                <strong>{pct(bench.latencySaving)}</strong> · escalation rate{" "}
                {pct(bench.escalationRate)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No benchmark file yet. Run <code>bun run bench:real</code> with{" "}
              <code>GROQ_API_KEY</code> set; it writes <code>public/real-benchmark.json</code> and
              this table appears.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
