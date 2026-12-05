import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const IntroScene = lazy(() => import("./IntroScene"));

const INTRO_MS = 3000;
const REDUCED_MS = 1200;
const FADE_MS = 500;
/** Longest wait for the 3D flight to draw its first frame before the countdown starts anyway. */
const READY_WAIT_MS = 1500;

/** Plays once per page load; moving between pages does not replay it. */
let played = false;

/** Three-second 3D opening shown over the home page. It can be skipped and never blocks the page for longer. */
export function IntroScreen() {
  const [open, setOpen] = useState(!played);
  const [leaving, setLeaving] = useState(false);
  const [duration, setDuration] = useState(INTRO_MS);
  const [flight, setFlight] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!open) return;
    played = true;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setDuration(reduced ? REDUCED_MS : INTRO_MS);
    setFlight(!reduced);
    if (reduced) setStarted(true);
    // The countdown starts with the flight's first frame, so loading time never eats into it.
    const fallback = window.setTimeout(() => setStarted(true), READY_WAIT_MS);
    const skip = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLeaving(true);
    };
    window.addEventListener("keydown", skip);
    return () => {
      clearTimeout(fallback);
      window.removeEventListener("keydown", skip);
    };
  }, [open]);

  useEffect(() => {
    if (!started) return;
    const leave = window.setTimeout(() => setLeaving(true), duration);
    return () => clearTimeout(leave);
  }, [started, duration]);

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
      data-started={started}
      className="intro-screen fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-background px-6 text-center"
      style={{ ["--intro-ms" as string]: `${duration}ms` }}
    >
      <div className="aurora" aria-hidden />
      {flight && (
        <div className="absolute inset-0" aria-hidden>
          <ClientOnly fallback={null}>
            <Suspense fallback={null}>
              <IntroScene seconds={INTRO_MS / 1000} onReady={() => setStarted(true)} />
            </Suspense>
          </ClientOnly>
        </div>
      )}
      <div
        aria-hidden
        className="absolute inset-0 bg-radial from-background/70 via-background/20 to-transparent"
      />
      <p className="intro-in relative font-mono text-xs uppercase tracking-[0.35em] text-accent">
        NeuroRoute
      </p>
      <p className="intro-title text-gradient relative mt-4 text-5xl font-semibold uppercase sm:text-7xl">
        Enter Neuro
      </p>
      <p
        className="intro-in relative mt-5 max-w-md text-sm text-foreground/80 sm:text-base"
        style={{ animationDelay: "0.9s" }}
      >
        Every request designs its own pathway.
      </p>
      <div className="absolute inset-x-0 bottom-0">
        <div className="mx-auto flex max-w-7xl items-center justify-end px-5 pb-5">
          <Button type="button" variant="ghost" size="sm" onClick={() => setLeaving(true)}>
            Skip intro
          </Button>
        </div>
        <div className="h-0.5 w-full bg-secondary">
          {started && <div className="intro-progress h-full bg-gradient-primary" />}
        </div>
      </div>
    </div>
  );
}
