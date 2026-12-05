import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useMemo } from "react";
import { AmbientBackground } from "@/components/neuro/AmbientBackground";
import { IntroScreen } from "@/components/neuro/IntroScreen";
import { SiteHeader } from "@/components/neuro/SiteHeader";
import { Reveal } from "@/components/neuro/Reveal";
import { TiltCard } from "@/components/neuro/TiltCard";
import { runBenchmark } from "@/lib/neuroroute/engine";

const NeuralScene = lazy(() => import("@/components/neuro/NeuralScene"));
const RoutingScene = lazy(() => import("@/components/neuro/RoutingScene"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NeuroRoute — Self-Optimizing AI Inference Architecture" },
      {
        name: "description",
        content:
          "An adaptive AI inference system that designs its own model, retrieval, tool and verification pathway for every request.",
      },
      { property: "og:title", content: "NeuroRoute — Self-Optimizing AI Inference" },
      {
        property: "og:description",
        content:
          "Dynamic routing, confidence estimation and automatic escalation — up to 2x faster than a fixed pipeline.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const QUESTIONS = [
  "Which model should run?",
  "Whether retrieval is necessary",
  "Whether vision/audio processing is required",
  "Whether an external tool should be invoked",
  "Whether another model should verify the result",
  "How much computational budget should be allocated",
  "When the system should stop reasoning",
];

const PIPELINE = [
  "Input",
  "Semantic Cache",
  "Complexity Estimator",
  "Model/Tool Graph",
  "Execution",
  "Confidence Check",
  "Escalation / Termination",
];

const TIERS = [
  { name: "Easy request", path: "Neuro-Mini 1.5B", ms: "~110 ms", tone: "text-success" },
  {
    name: "Moderate request",
    path: "RAG · Math · Code · Live API + Neuro-Mid 8B",
    ms: "~515 ms",
    tone: "text-primary",
  },
  {
    name: "High-risk request",
    path: "RAG + Pro 70B + Challenger + Verifier + Policy",
    ms: "~1.9 s",
    tone: "text-accent",
  },
  { name: "Repeated query", path: "Semantic Cache", ms: "~2.4 ms · $0", tone: "text-warning" },
];

const FEATURES = [
  {
    t: "Dynamic Model & Tool Graph",
    d: "Compiles a parallel-stage DAG per request: vision, audio, RAG, symbolic math, code analysis, live APIs, models and verifiers.",
  },
  {
    t: "Confidence & Escalation",
    d: "Scores model confidence, grounding and tool agreement. Below target, it climbs the model ladder automatically.",
  },
  {
    t: "Self-Optimizing Policy",
    d: "Per-tier thresholds and budgets that tune themselves from observed quality and feedback.",
  },
  {
    t: "Prompt-Injection Guardrail",
    d: "Adversarial overrides are flagged high-risk and sandboxed before any model sees them.",
  },
  {
    t: "Semantic Cache",
    d: "Repeated and near-duplicate questions resolve in milliseconds at zero cost.",
  },
  {
    t: "Cost / Latency Tracking",
    d: "Every node reports its latency and cost, compared live against a fixed heavy pipeline.",
  },
];

// The judging criteria and weights come from the hackathon brief.
const CHECKLIST = [
  {
    weight: "Technical · 25%",
    t: "At least three models and components",
    d: "Three model tiers plus challenger, verifier, retrieval, math solver, code rules, live APIs, cache and guardrail.",
    to: "/playground",
    cta: "Run the presets",
  },
  {
    weight: "Innovation · 20%",
    t: "Dynamic routing",
    d: "Every request builds its own graph and shows all seven pathway decisions.",
    to: "/playground",
    cta: "See a graph build",
  },
  {
    weight: "Technical · 25%",
    t: "Confidence and automatic escalation",
    d: "Confidence is scored against a target; when it falls short the request climbs Mini → Mid → Pro.",
    to: "/playground",
    cta: "Trigger an escalation",
  },
  {
    weight: "Impact · 20%",
    t: "Cost, latency and measurable improvement",
    d: "Adaptive versus fixed pipeline comparison, downloadable reports and a savings calculator.",
    to: "/impact",
    cta: "Open the calculator",
  },
  {
    weight: "Bonus",
    t: "Real hosted models",
    d: "Hosted Llama models behind retries, a response cache and a daily spend cap.",
    to: "/real",
    cta: "Open real models",
  },
  {
    weight: "Bonus",
    t: "Security",
    d: "Live redaction of personal data and secrets, and blocking of injection payloads.",
    to: "/security",
    cta: "Try the security demo",
  },
] as const;

function Index() {
  const bench = useMemo(() => runBenchmark(), []);
  const speedup = (bench.fixedAvgMs / bench.adaptiveAvgMs).toFixed(2);
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background text-foreground">
      <IntroScreen />
      <AmbientBackground />
      <div className="relative z-10">
        <SiteHeader />

        {/* Hero */}
        <section className="relative isolate overflow-hidden lg:min-h-[800px]">
          <div className="absolute inset-0 -z-20 dot-grid opacity-40" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-linear-to-b from-transparent to-background" />
          <div className="pointer-events-none relative z-10 mx-auto flex max-w-7xl flex-col items-start px-5 pt-20 sm:pt-28 lg:pt-32">
            <span className="animate-rise font-mono text-xs uppercase tracking-[0.3em] text-accent">
              Adaptive AI inference
            </span>
            <h1
              className="animate-rise mt-5 max-w-3xl text-5xl font-semibold leading-[1.02] tracking-tight sm:text-7xl lg:max-w-[560px] lg:text-6xl xl:text-7xl"
              style={{ animationDelay: "120ms" }}
            >
              Every request designs <span className="text-gradient">its own pathway.</span>
            </h1>
            <p
              className="animate-rise mt-6 max-w-xl text-lg text-muted-foreground"
              style={{ animationDelay: "240ms" }}
            >
              Stop sending “What is the capital of France?” to a 70B reasoning pipeline. NeuroRoute
              picks the model, tools, retrieval and verification — and knows when to stop.
            </p>
            <div
              className="animate-rise pointer-events-auto mt-9 flex flex-wrap gap-3"
              style={{ animationDelay: "360ms" }}
            >
              <Link
                to="/playground"
                className="rounded-full bg-gradient-primary px-6 py-3 font-medium text-primary-foreground shadow-glow transition-transform hover:scale-105"
              >
                Route a request →
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("neuroroute:open-copilot"))}
                className="rounded-full border border-primary/50 bg-primary/10 px-6 py-3 font-medium text-foreground backdrop-blur transition-colors hover:bg-primary/20"
              >
                Neuro Copilot · Ctrl+K
              </button>
              <Link
                to="/"
                hash="architecture"
                className="rounded-full border border-border bg-card/60 px-6 py-3 font-medium backdrop-blur transition-colors hover:bg-secondary"
              >
                See the architecture
              </Link>
            </div>
            <dl
              className="animate-rise mt-14 grid w-full max-w-xl grid-cols-3 gap-6 border-t border-border/60 pt-6"
              style={{ animationDelay: "480ms" }}
            >
              {[
                [`${Math.round(bench.latencyGain * 100)}%`, "faster on average"],
                [`${Math.round(bench.costGain * 100)}%`, "lower cost"],
                [`${Math.round(bench.routingAccuracy * 100)}%`, "routing accuracy"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="text-3xl font-semibold sm:text-4xl">{v}</dt>
                  <dd className="mt-1 text-xs text-muted-foreground sm:text-sm">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div
            aria-hidden
            className="relative mt-6 h-[400px] w-full lg:absolute lg:inset-y-0 lg:right-0 lg:mt-0 lg:h-auto lg:w-[60%]"
          >
            <ClientOnly fallback=<RoutingScene />>
              <Suspense fallback=<RoutingScene />>
                <NeuralScene />
              </Suspense>
            </ClientOnly>
            <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-40 bg-linear-to-r from-background to-transparent lg:block" />
          </div>
        </section>

        {/* Challenge */}
        <section className="mx-auto max-w-7xl px-5 py-24">
          <div className="grid gap-12 lg:grid-cols-2">
            <Reveal>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">Challenge</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-tight">
                Not just which model — the whole computation.
              </h2>
              <p className="mt-5 text-muted-foreground">
                Instead of selecting only a model, the system dynamically determines, for each
                input:
              </p>
            </Reveal>
            <ul className="space-y-3">
              {QUESTIONS.map((q, i) => (
                <Reveal key={q} delay={i * 70}>
                  <li className="group flex items-center gap-4 rounded-xl border border-border/70 bg-card/50 px-5 py-4 transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:bg-card">
                    <span className="font-mono text-xs text-primary">0{i + 1}</span>
                    <span className="min-w-0">{q}</span>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* Architecture */}
        <section
          id="architecture"
          className="relative border-y border-border/60 bg-card/20 py-24 backdrop-blur-sm"
        >
          <div className="absolute inset-0 -z-10 dot-grid opacity-25" />
          <div className="mx-auto max-w-7xl px-5">
            <Reveal>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">
                Required architecture
              </p>
              <h2 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight">
                A closed loop from input to termination.
              </h2>
            </Reveal>
            <Reveal delay={150} className="mt-12">
              <div className="relative">
                <div className="flow-line absolute left-0 right-0 top-1/2 hidden h-px lg:block" />
                <ol className="relative grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
                  {PIPELINE.map((p, i) => (
                    <li
                      key={p}
                      className="rounded-xl border border-border bg-background/90 p-4 font-mono text-sm backdrop-blur transition-transform hover:-translate-y-1"
                      style={{ transform: `perspective(800px) rotateY(${(i - 3) * -4}deg)` }}
                    >
                      <span className="text-xs text-primary">{String(i + 1).padStart(2, "0")}</span>
                      <div className="mt-2">{p}</div>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>

            <Reveal delay={100} className="mt-16">
              <div className="relative h-[440px] overflow-hidden rounded-2xl border border-border bg-background/60 shadow-glow">
                <p className="absolute left-5 top-4 z-10 font-mono text-xs uppercase tracking-[0.25em] text-muted-foreground">
                  Live routing · packet speed = real latency
                </p>
                <ClientOnly fallback=<RoutingScene />>
                  <Suspense fallback=<RoutingScene />>
                    <RoutingScene />
                  </Suspense>
                </ClientOnly>
              </div>
            </Reveal>

            <div className="mt-16 grid gap-4 md:grid-cols-2">
              {TIERS.map((t, i) => (
                <Reveal key={t.name} delay={i * 90}>
                  <TiltCard className="rounded-xl">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-border bg-background/80 px-5 py-5 font-mono text-sm">
                      <div className="min-w-0">
                        <div className={t.tone}>{t.name}</div>
                        <div className="mt-1 truncate text-muted-foreground">→ {t.path}</div>
                      </div>
                      <div className="shrink-0 text-right text-base">{t.ms}</div>
                    </div>
                  </TiltCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-7xl px-5 py-24">
          <Reveal>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">
              Expected output
            </p>
            <h2 className="mt-4 text-4xl font-semibold tracking-tight">
              Everything the brief asked for. Measured.
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.t} delay={i * 80}>
                <TiltCard className="rounded-2xl">
                  <article className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card p-6 transition-all duration-500 hover:border-primary/50 hover:shadow-glow">
                    <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-primary opacity-10 blur-2xl transition-opacity group-hover:opacity-30" />
                    <h3 className="text-lg font-semibold">{f.t}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.d}</p>
                  </article>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Benchmark */}
        <section
          id="benchmark"
          className="border-t border-border/60 bg-card/20 py-24 backdrop-blur-sm"
        >
          <div className="mx-auto max-w-7xl px-5">
            <Reveal>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">Benchmark</p>
              <h2 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight">
                {speedup}× faster than a fixed heavy pipeline, on {bench.rows.length} live
                workloads.
              </h2>
              <p className="mt-4 max-w-2xl text-muted-foreground">
                These numbers are computed in your browser right now by the same engine the
                playground uses.
              </p>
            </Reveal>
            <Reveal
              delay={150}
              className="mt-10 overflow-x-auto rounded-2xl border border-border bg-background"
            >
              <table className="w-full min-w-[560px] font-mono text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="p-4 font-normal">Metric</th>
                    <th className="p-4 text-right font-normal">Fixed pipeline</th>
                    <th className="p-4 text-right font-normal">NeuroRoute</th>
                    <th className="p-4 text-right font-normal">Improvement</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-border/60">
                    <td className="p-4">Average latency</td>
                    <td className="p-4 text-right">{bench.fixedAvgMs.toLocaleString()} ms</td>
                    <td className="p-4 text-right text-primary">
                      {bench.adaptiveAvgMs.toLocaleString()} ms
                    </td>
                    <td className="p-4 text-right text-success">
                      {Math.round(bench.latencyGain * 100)}% faster
                    </td>
                  </tr>
                  <tr className="border-b border-border/60">
                    <td className="p-4">Total workload cost</td>
                    <td className="p-4 text-right">${bench.fixedCost.toFixed(4)}</td>
                    <td className="p-4 text-right text-primary">
                      ${bench.adaptiveCost.toFixed(4)}
                    </td>
                    <td className="p-4 text-right text-success">
                      {Math.round(bench.costGain * 100)}% cheaper
                    </td>
                  </tr>
                  <tr className="border-b border-border/60">
                    <td className="p-4">Tier routing accuracy</td>
                    <td className="p-4 text-right text-muted-foreground">n/a</td>
                    <td className="p-4 text-right text-primary">
                      {Math.round(bench.routingAccuracy * 100)}%
                    </td>
                    <td className="p-4 text-right">
                      {bench.rows.filter((r) => r.tier === r.expected).length}/{bench.rows.length}{" "}
                      matched
                    </td>
                  </tr>
                  <tr>
                    <td className="p-4">Escalation rate</td>
                    <td className="p-4 text-right text-muted-foreground">n/a</td>
                    <td className="p-4 text-right text-primary">
                      {(bench.escalationRate * 100).toFixed(1)}%
                    </td>
                    <td className="p-4 text-right">auto-recovery on low confidence</td>
                  </tr>
                </tbody>
              </table>
            </Reveal>
            <Reveal delay={250} className="mt-8 space-y-2">
              {bench.rows.map((r) => (
                <div
                  key={r.query}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate text-muted-foreground">{r.query}</div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-gradient-primary"
                        style={{ width: `${(r.latencyMs / r.baselineMs) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="shrink-0 font-mono">
                    {r.tier.replace("_", "-")} · {Math.round(r.latencyMs)} ms
                  </span>
                </div>
              ))}
            </Reveal>
          </div>
        </section>

        {/* Judging checklist */}
        <section id="checklist" className="mx-auto max-w-7xl px-5 py-24">
          <Reveal>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">
              Judging checklist
            </p>
            <h2 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight">
              Every criterion, one click from a live demo.
            </h2>
          </Reveal>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CHECKLIST.map((c, i) => (
              <Reveal key={c.t} delay={i * 70}>
                <TiltCard className="rounded-2xl">
                  <li className="flex h-full flex-col rounded-2xl border border-border bg-card p-6">
                    <div className="flex items-center justify-between gap-3 font-mono text-xs">
                      <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
                      <span className="rounded-full border border-border px-2.5 py-1 text-muted-foreground">
                        {c.weight}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">{c.t}</h3>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {c.d}
                    </p>
                    <Link
                      to={c.to}
                      className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary transition-colors hover:text-foreground"
                    >
                      {c.cta} →
                    </Link>
                  </li>
                </TiltCard>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-5 py-28 text-center">
          <Reveal>
            <h2 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
              Watch it route your question.
            </h2>
            <Link
              to="/playground"
              className="mt-8 inline-block rounded-full bg-gradient-primary px-8 py-4 font-medium text-primary-foreground shadow-glow transition-transform hover:scale-105"
            >
              Open the playground →
            </Link>
          </Reveal>
        </section>
        <footer className="border-t border-border/60 py-8 text-center font-mono text-xs text-muted-foreground">
          NeuroRoute · Copyright © 2026 Mohit (mohitsinha2005) · Evaluation Only (All Rights
          Reserved)
        </footer>
      </div>
    </div>
  );
}
