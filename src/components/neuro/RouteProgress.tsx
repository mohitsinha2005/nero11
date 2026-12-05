import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const PHASES = [
  "Security scan",
  "Complexity estimate",
  "Execution graph",
  "Confidence check",
  "Answer",
];

/** Stepper above the playground result: shows which part of the pipeline the replay has reached. */
export function RouteProgress({ visible, stages }: { visible: number; stages: number }) {
  // The scan and estimate are instant; the graph, check and answer follow the staged replay.
  const phase = visible < stages ? 2 : visible === stages ? 3 : visible === stages + 1 ? 4 : 5;
  return (
    <div
      className="glass-panel mt-8 rounded-2xl px-4 py-4 sm:px-6"
      role="group"
      aria-label="Pipeline progress"
    >
      <div className="relative">
        <div className="absolute inset-x-[10%] top-3 h-px bg-border" aria-hidden />
        <div
          aria-hidden
          className="absolute left-[10%] top-3 h-px bg-gradient-primary transition-[width] duration-700 ease-out"
          style={{ width: `${(Math.min(phase, PHASES.length - 1) / (PHASES.length - 1)) * 80}%` }}
        />
        <ol className="relative grid grid-cols-5">
          {PHASES.map((label, i) => {
            const done = i < phase;
            const active = i === phase;
            return (
              <li
                key={label}
                aria-current={active ? "step" : undefined}
                className="flex min-w-0 flex-col items-center gap-2 text-center"
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full border bg-background font-mono text-[10px] transition-colors duration-500",
                    done && "border-success/70 text-success",
                    active && "node-active border-primary text-primary",
                    !done && !active && "border-border text-muted-foreground",
                  )}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span
                  className={cn(
                    "px-1 font-mono text-[10px] uppercase leading-tight tracking-wider sm:text-[11px]",
                    done || active ? "text-foreground" : "text-muted-foreground",
                    !active && "hidden sm:block",
                  )}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Counts up to a number when it changes; shows it directly when reduced motion is preferred. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 700);
      setShown(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="tabular-nums">{format(shown)}</span>;
}
