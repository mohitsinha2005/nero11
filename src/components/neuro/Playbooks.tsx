import { useMemo } from "react";
import {
  ArrowRight,
  Boxes,
  HeartPulse,
  Landmark,
  Scale,
  ShieldAlert,
  Siren,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { estimate, pct, type Tier } from "@/lib/neuroroute/engine";
import { REAL_WORLD_SCENARIOS, type RealWorldScenario } from "@/lib/neuroroute/scenarios";
import { cn } from "@/lib/utils";

const DOMAIN_ICON: Record<RealWorldScenario["domain"], LucideIcon> = {
  Healthcare: HeartPulse,
  FinOps: Landmark,
  DevSecOps: ShieldAlert,
  Logistics: Truck,
  "Legal & Risk": Scale,
  "Disaster Response": Siren,
  "ML Platform": Boxes,
};

const TIER_LOOK: Record<Tier, { label: string; badge: string; icon: string; bar: string }> = {
  EASY: {
    label: "Easy",
    badge: "bg-accent/15 text-accent",
    icon: "bg-accent/12 text-accent",
    bar: "bg-accent",
  },
  MODERATE: {
    label: "Moderate",
    badge: "bg-primary/15 text-primary",
    icon: "bg-primary/12 text-primary",
    bar: "bg-primary",
  },
  HARD: {
    label: "Hard",
    badge: "bg-highlight/15 text-highlight",
    icon: "bg-highlight/12 text-highlight",
    bar: "bg-highlight",
  },
  HIGH_RISK: {
    label: "High risk",
    badge: "bg-rose/15 text-rose",
    icon: "bg-rose/12 text-rose",
    bar: "bg-rose",
  },
};

/** One-click real-world cases. The tier, time budget and confidence target on each card come from the router itself. */
export function Playbooks({
  disabled,
  activeId,
  onRun,
}: {
  disabled: boolean;
  activeId: string | null;
  onRun: (scenario: RealWorldScenario) => void;
}) {
  const cards = useMemo(
    () =>
      REAL_WORLD_SCENARIOS.map((scenario) => ({
        scenario,
        plan: estimate(scenario.query, scenario.modality),
      })),
    [],
  );
  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ scenario, plan }, index) => {
        const Icon = DOMAIN_ICON[scenario.domain];
        const look = TIER_LOOK[plan.tier];
        const active = scenario.id === activeId;
        return (
          <li key={scenario.id} className="node-pop" style={{ animationDelay: `${index * 50}ms` }}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onRun(scenario)}
              className={cn(
                "group relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-background/70 p-4 text-left transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50",
                active ? "border-foreground/40 shadow-glow" : "border-border",
              )}
            >
              <span aria-hidden className={cn("absolute inset-x-0 top-0 h-0.5", look.bar)} />
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      look.icon,
                    )}
                  >
                    <Icon className="size-4.5" aria-hidden />
                  </span>
                  <span className="truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {scenario.domain}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider",
                    look.badge,
                  )}
                >
                  {look.label}
                </span>
              </span>
              <span className="mt-3 block text-sm font-semibold leading-snug text-foreground">
                {scenario.title}
              </span>
              <span className="mt-1.5 block text-xs leading-relaxed text-muted-foreground">
                {scenario.problemSummary}
              </span>
              <span className="mb-3 mt-3 flex flex-wrap gap-1.5">
                {scenario.highlights.map((highlight) => (
                  <span
                    key={highlight}
                    className="rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground/80"
                  >
                    {highlight}
                  </span>
                ))}
              </span>
              <span className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 font-mono text-[10px] text-muted-foreground">
                <span>
                  Budget {plan.budgetMs} ms · target {pct(plan.confidenceTarget)}
                </span>
                <span className="flex items-center gap-1 text-foreground/80 transition-colors group-hover:text-foreground">
                  Run
                  <ArrowRight
                    className="size-3 transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
