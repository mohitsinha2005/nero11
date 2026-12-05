import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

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
    // The animated scenes and diagrams follow the same pause control.
    document.documentElement.dataset["motion"] = motion ? "on" : "off";
    window.dispatchEvent(new CustomEvent("neuroroute:motion", { detail: motion }));
  }, [motion]);
  return (
    <>
      {/* Quiet, still backdrop: a soft glow and a faint grid that fades out down the page. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="aurora" />
        <div className="backdrop-grid absolute inset-0" />
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="fixed bottom-4 left-4 z-40 bg-background/90"
        disabled={reduced}
        aria-label={motion ? "Pause motion" : "Resume motion"}
        title={
          reduced
            ? "Reduced motion preference enabled"
            : motion
              ? "Pause motion"
              : "Resume motion"
        }
        onClick={() => setPaused(!paused)}
      >
        {motion ? <Pause /> : <Play />}
      </Button>
    </>
  );
}
