import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const INTRO_MS = 5000;
const REDUCED_MS = 1500;
const FADE_MS = 600;
const STEPS = ["Estimate complexity", "Route to the right model", "Verify confidence"];

/** Plays once per page load; moving between pages does not replay it. */
let played = false;

/** Five-second opening shown over the home page. It can be skipped and never blocks the page for longer. */
export function IntroScreen() {
  const [open, setOpen] = useState(!played);
  const [leaving, setLeaving] = useState(false);
  const [duration, setDuration] = useState(INTRO_MS);

  useEffect(() => {
    if (!open) return;
    played = true;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? REDUCED_MS : INTRO_MS;
    setDuration(ms);
    const leave = window.setTimeout(() => setLeaving(true), ms);
    const skip = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLeaving(true);
    };
    window.addEventListener("keydown", skip);
    return () => {
      clearTimeout(leave);
      window.removeEventListener("keydown", skip);
    };
  }, [open]);

  useEffect(() => {
    if (!leaving) return;
    const close = window.setTimeout(() => setOpen(false), FADE_MS);
    return () => clearTimeout(close);
  }, [leaving]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-label="NeuroRoute intro"
      data-leaving={leaving}
      className="intro-screen fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-background px-6 text-center"
      style={{ ["--intro-ms" as string]: `${duration}ms` }}
    >
      <div className="absolute inset-0 dot-grid opacity-30" aria-hidden />
      <div
        aria-hidden
        className="absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/20 blur-3xl"
      />
      <div className="relative flex h-40 w-40 items-center justify-center">
        {[0, 0.9, 1.8].map((delay) => (
          <span
            key={delay}
            aria-hidden
            className="intro-ring absolute inset-0 rounded-full border border-primary/60"
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
        <svg viewBox="0 0 32 32" className="relative h-24 w-24" aria-hidden>
          <defs>
            <linearGradient id="intro-g" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="var(--primary)" />
              <stop offset="1" stopColor="var(--accent)" />
            </linearGradient>
          </defs>
          <path
            pathLength={1}
            d="M5 16 L13 8 L13 24 Z M13 8 L27 16 L13 24"
            fill="none"
            stroke="url(#intro-g)"
            strokeWidth="1.8"
            strokeLinejoin="round"
            className="intro-draw"
          />
          <circle cx="5" cy="16" r="2.4" fill="var(--primary)" />
          <circle cx="27" cy="16" r="2.4" fill="var(--accent)" />
        </svg>
      </div>
      <p
        className="intro-in relative mt-8 text-5xl font-semibold tracking-tight sm:text-6xl"
        style={{ animationDelay: "0.5s" }}
      >
        Neuro<span className="text-gradient">Route</span>
      </p>
      <p
        className="intro-in relative mt-3 max-w-md text-muted-foreground"
        style={{ animationDelay: "0.9s" }}
      >
        Self-optimizing AI inference: every request gets its own pathway.
      </p>
      <ol className="relative mt-9 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-mono text-xs uppercase tracking-widest">
        {STEPS.map((step, i) => (
          <li
            key={step}
            className="intro-in flex items-center gap-3"
            style={{ animationDelay: `${1.5 + i * 0.9}s` }}
          >
            {i > 0 && <span aria-hidden className="flow-line hidden h-px w-8 sm:block" />}
            <span className="rounded-full border border-primary/50 bg-card/70 px-3 py-1.5 text-foreground/90">
              <span className="mr-2 text-accent">0{i + 1}</span>
              {step}
            </span>
          </li>
        ))}
      </ol>
      <div className="absolute inset-x-0 bottom-0">
        <div className="mx-auto flex max-w-7xl items-center justify-end px-5 pb-5">
          <Button type="button" variant="ghost" size="sm" onClick={() => setLeaving(true)}>
            Skip intro
          </Button>
        </div>
        <div className="h-0.5 w-full bg-secondary">
          <div className="intro-progress h-full bg-gradient-primary" />
        </div>
      </div>
    </div>
  );
}
