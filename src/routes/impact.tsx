import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/neuro/SiteHeader";
import { AmbientBackground } from "@/components/neuro/AmbientBackground";
import { ReportActions } from "@/components/neuro/ReportActions";
import { runBenchmark } from "@/lib/neuroroute/engine";
import { projectImpact } from "@/lib/neuroroute/impact";
import { createImpactReport } from "@/lib/neuroroute/report";

export const Route = createFileRoute("/impact")({
  head: () => ({
    meta: [
      { title: "Impact — NeuroRoute" },
      {
        name: "description",
        content:
          "Turn measured benchmark results into monthly and annual LLM cost savings for your own traffic volume.",
      },
    ],
  }),
  component: ImpactPage,
});

interface Sys {
  accuracy: number;
  avgCostUsd: number;
  avgLatencyMs: number;
}
interface Bench {
  date: string;
  n: number;
  systems: { adaptive: Sys; fixed: Sys };
  byCategory: Record<string, { adaptive: number; fixed: number }>;
}

interface Usage {
  since: string;
  requests: number;
  cacheHits: number;
  cacheHitRate: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  escalationRate: number;
  lowConfidenceRate: number;
  tiers: Record<string, number>;
  budget: { capUsd: number; spentUsd: number };
}

const card = "rounded-2xl border border-border bg-card p-5";
const money = (v: number) =>
  `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

const SCENARIOS = [
  {
    title: "Customer support assistant",
    text: "Most tickets are FAQs a small model can answer; refund, legal or safety questions need retrieval and verification. A fixed pipeline pays the heavy price for all of them.",
  },
  {
    title: "Internal HR / IT helpdesk",
    text: "Policy questions are best answered from company documents. NeuroRoute retrieves first and escalates only when confidence is low.",
  },
  {
    title: "Health and finance information tools",
    text: "Risky questions must never take the cheapest path. NeuroRoute treats risk as a routing signal and sends them to verification, with personal data masked first.",
  },
];

function ImpactPage() {
  const [bench, setBench] = useState<Bench | null>(null);
  const [queries, setQueries] = useState(100_000);
  const [platform, setPlatform] = useState(0);
  const [fixedCost, setFixedCost] = useState("");
  const [adaptiveCost, setAdaptiveCost] = useState("");
  const [usage, setUsage] = useState<Usage | null>(null);

  useEffect(() => {
    fetch("/real-benchmark.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Bench | null) => {
        setBench(j);
        if (j) {
          setFixedCost(String(j.systems.fixed.avgCostUsd));
          setAdaptiveCost(String(j.systems.adaptive.avgCostUsd));
        }
      })
      .catch(() => setBench(null));
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Usage | null) => setUsage(j))
      .catch(() => setUsage(null));
  }, []);

  const r = projectImpact({
    monthlyQueries: queries,
    fixedCostPerQuery: Number(fixedCost),
    adaptiveCostPerQuery: Number(adaptiveCost),
    platformCostMonthly: platform,
  });
  const accGap = bench ? bench.systems.adaptive.accuracy - bench.systems.fixed.accuracy : 0;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <AmbientBackground />
      <SiteHeader />
      <main className="relative mx-auto max-w-5xl space-y-8 px-5 py-10">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">
            What does adaptive routing save?
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Every AI feature has a running cost that grows with usage. Enter your volume and see the
            projected saving, using per-query costs measured on real models.
          </p>
        </header>

        <section className={card}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Queries per month
              <input
                type="number"
                min={0}
                value={queries}
                onChange={(e) => setQueries(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 font-mono"
              />
            </label>
            <label className="text-sm">
              Platform / hosting cost per month (USD)
              <input
                type="number"
                min={0}
                value={platform}
                onChange={(e) => setPlatform(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 font-mono"
              />
            </label>
            <label className="text-sm">
              Fixed pipeline cost per query (USD)
              <input
                type="number"
                step="any"
                min={0}
                value={fixedCost}
                onChange={(e) => setFixedCost(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 font-mono"
              />
            </label>
            <label className="text-sm">
              Adaptive cost per query (USD)
              <input
                type="number"
                step="any"
                min={0}
                value={adaptiveCost}
                onChange={(e) => setAdaptiveCost(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 font-mono"
              />
            </label>
          </div>
          {bench ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Per-query costs prefilled from the real-model benchmark ({bench.n} queries,{" "}
              {bench.date}). Edit them to match your own measurements.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span>
                No real-model benchmark yet: run <code>bun run bench:real</code> to prefill measured
                Groq costs, or
              </span>
              <button
                type="button"
                onClick={() => {
                  const sim = runBenchmark();
                  setFixedCost((sim.fixedCost / sim.rows.length).toFixed(6));
                  setAdaptiveCost((sim.adaptiveCost / sim.rows.length).toFixed(6));
                }}
                className="rounded-full border border-border px-3 py-1 font-mono text-[11px] text-foreground hover:border-primary"
              >
                Load simulation defaults
              </button>
            </div>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-4" aria-live="polite">
          {[
            ["Fixed pipeline / month", money(r.fixedMonthly)],
            ["Adaptive / month", money(r.adaptiveMonthly)],
            ["Net monthly saving", `${money(r.netMonthlySaving)} (${pct(r.savingPct)})`],
            ["Net annual saving", money(r.netAnnualSaving)],
          ].map(([label, value]) => (
            <div key={label} className={card}>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 font-mono text-lg">{value}</p>
            </div>
          ))}
        </section>
        {r.breakEvenQueries !== null && platform > 0 && (
          <p className="text-sm text-muted-foreground">
            Break-even: about {r.breakEvenQueries.toLocaleString()} queries per month cover the
            platform cost.
          </p>
        )}

        {(Number(fixedCost) > 0 || Number(adaptiveCost) > 0) && (
          <section className={card}>
            <h2 className="text-base font-semibold">Export ROI &amp; Savings Report</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Download this monthly and annual projection as a clean PDF, Markdown, Text, or JSON
              brief for judges or stakeholders.
            </p>
            <ReportActions
              prebuiltReport={createImpactReport({
                monthlyQueries: queries,
                fixedCostPerQuery: Number(fixedCost) || 0,
                adaptiveCostPerQuery: Number(adaptiveCost) || 0,
                platformCostMonthly: platform,
                fixedMonthly: r.fixedMonthly,
                adaptiveMonthly: r.adaptiveMonthly,
                netMonthlySaving: r.netMonthlySaving,
                netAnnualSaving: r.netAnnualSaving,
                savingPct: r.savingPct,
                breakEvenQueries: r.breakEvenQueries,
                sourceLabel: bench ? `measured Groq (${bench.n} queries)` : "simulation / custom",
              })}
            />
          </section>
        )}

        {bench && (
          <section className={card}>
            <h2 className="text-lg font-semibold">Quality check</h2>
            <p className="mt-2 text-sm">
              Accuracy on the benchmark: adaptive{" "}
              <strong>{pct(bench.systems.adaptive.accuracy)}</strong> vs fixed{" "}
              <strong>{pct(bench.systems.fixed.accuracy)}</strong>.
            </p>
            {accGap < -0.02 && (
              <p className="mt-2 text-sm text-destructive" role="alert">
                Adaptive routing was more than 2 points less accurate here. Weigh the saving against
                that quality loss.
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Savings depend on your traffic mix: the benchmark is{" "}
              {Object.keys(bench.byCategory).join(", ")} questions, and a workload with more hard or
              high-risk requests will save less.
            </p>
          </section>
        )}

        <section className={card}>
          <h2 className="text-lg font-semibold">Live usage (this server)</h2>
          {usage && usage.requests > 0 ? (
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Requests</p>
                <p className="font-mono">{usage.requests}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Cache hit rate</p>
                <p className="font-mono">{pct(usage.cacheHitRate)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Avg latency</p>
                <p className="font-mono">{Math.round(usage.avgLatencyMs)} ms</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Escalation rate</p>
                <p className="font-mono">{pct(usage.escalationRate)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total cost</p>
                <p className="font-mono">${usage.totalCostUsd.toFixed(6)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Needs review</p>
                <p className="font-mono">{pct(usage.lowConfidenceRate)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Daily budget used</p>
                <p className="font-mono">
                  ${usage.budget.spentUsd.toFixed(4)} / ${usage.budget.capUsd.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Tier mix</p>
                <p className="font-mono">
                  {Object.entries(usage.tiers)
                    .map(([t, n]) => `${t} ${n}`)
                    .join(" · ")}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No real-model requests yet on this server. Use the Copilot or the Real models page and
              this panel fills in. Only counts are kept, never your questions.
            </p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold">Where it applies</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            {SCENARIOS.map((s) => (
              <div key={s.title} className={card}>
                <h3 className="font-medium">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            These are use cases for the approach, not customer results.
          </p>
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">Why this is different from a model picker</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              It plans a whole path per request: cache, retrieval, tools, verification, not just
              which model.
            </li>
            <li>
              Risk is a routing signal: medical, legal, financial and security requests go to
              verification.
            </li>
            <li>
              Safety runs before any provider call: personal data is masked and injection attempts
              are blocked.
            </li>
            <li>
              It proves itself: a held-out routing test and a real-model benchmark with measured
              cost, latency and accuracy.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
