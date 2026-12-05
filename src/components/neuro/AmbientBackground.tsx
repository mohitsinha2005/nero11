import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

const AmbientScene = lazy(() => import("./AmbientScene"));

export function AmbientBackground() {
  const [reduced, setReduced] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  const motion = !paused && !reduced;
  useEffect(() => {
    // Other scenes (the hero graph) follow the same pause control.
    document.documentElement.dataset["motion"] = motion ? "on" : "off";
    window.dispatchEvent(new CustomEvent("neuroroute:motion", { detail: motion }));
  }, [motion]);
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-90">
        <div className="aurora" />
        <ClientOnly fallback={null}>
          <Suspense fallback={null}>
            <AmbientScene motion={motion} />
          </Suspense>
        </ClientOnly>
        <div className="absolute inset-0 bg-linear-to-b from-background/10 via-background/10 to-background/50" />
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="fixed bottom-4 left-4 z-40 bg-background/90"
        disabled={reduced}
        aria-label={motion ? "Pause background motion" : "Resume background motion"}
        title={
          reduced
            ? "Reduced motion preference enabled"
            : motion
              ? "Pause background motion"
              : "Resume background motion"
        }
        onClick={() => setPaused(!paused)}
      >
        {motion ? <Pause /> : <Play />}
      </Button>
    </>
  );
}
