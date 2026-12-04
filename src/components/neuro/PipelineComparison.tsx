import { GitBranch, Layers, Leaf, TrendingDown, Timer } from "lucide-react";
import { type InferenceResult } from "@/lib/neuroroute/engine";

export function PipelineComparison({ result }: { result: InferenceResult }) {
  const costGain = 1 - result.costUsd / result.baseline.costUsd;
  const latencyGain = 1 - result.latencyMs / result.baseline.latencyMs;
  // Rough GPU-energy proxy: ~0.00025 g CO2 per ms of 70B-class inference saved
  const co2SavedGrams = Math.max(0, (result.baseline.latencyMs - result.latencyMs) * 0.00025);
  const difference = (gain: number) =>
    `${Math.abs(gain * 100).toFixed(1)}% ${gain >= 0 ? "lower" : "higher"}`;
  return (
    <section aria-label="Pipeline comparison" className="mt-8 border-y border-border py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Adaptive vs. fixed pipeline</h2>
        <span className="rounded-md border border-warning/40 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-warning">
          Simulation estimates
        </span>
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-3">
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm text-primary">
            <GitBranch className="size-4" /> NeuroRoute adaptive
          </h3>
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div>
              <p className="text-xl">{result.latencyMs} ms</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Estimated latency</p>
            </div>
            <div>
              <p className="text-xl">${result.costUsd.toFixed(5)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Estimated cost</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {result.cacheHit ? "Cached answer" : result.assessment.tier.replace("_", " ")} ·{" "}
            {result.escalations} escalations
          </p>
        </div>
        <div className="space-y-3 md:border-l md:border-border md:pl-6">
          <h3 className="flex items-center gap-2 text-sm text-muted-foreground">
            <Layers className="size-4" /> Fixed heavy pipeline
          </h3>
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div>
              <p className="text-xl">{result.baseline.latencyMs} ms</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Estimated latency</p>
            </div>
            <div>
              <p className="text-xl">${result.baseline.costUsd.toFixed(5)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Estimated cost</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Retrieval → 70B tier → verifier</p>
        </div>
        <div className="space-y-3 md:border-l md:border-border md:pl-6">
          <h3 className="text-sm font-medium">Estimated difference</h3>
          <p
            className={
              costGain >= 0
                ? "flex items-center gap-2 text-success"
                : "flex items-center gap-2 text-warning"
            }
          >
            <TrendingDown className="size-4" />
            <span className="font-mono">{difference(costGain)} cost</span>
          </p>
          <p
            className={
              latencyGain >= 0
                ? "flex items-center gap-2 text-success"
                : "flex items-center gap-2 text-warning"
            }
          >
            <Timer className="size-4" />
            <span className="font-mono">{difference(latencyGain)} latency</span>
          </p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Leaf className="size-3.5 text-success" />
            <span className="font-mono">~{co2SavedGrams.toFixed(3)} g CO₂ saved / req</span>
          </p>
        </div>
      </div>
      <p className="mt-5 text-[11px] text-muted-foreground">
        Local routing simulation, not live LLM inference. Costs, model confidence and stage timings
        are configured estimates; external API response time is excluded.
      </p>
    </section>
  );
}
