import { useRef, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Card that leans toward the mouse with a soft light following it. Touch and reduced motion stay flat. */
export function TiltCard({ children, className }: { children: ReactNode; className?: string }) {
  const card = useRef<HTMLDivElement>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const el = card.current;
    if (!el || event.pointerType !== "mouse") return;
    const box = el.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    el.style.setProperty("--tilt-x", `${((0.5 - y) * 9).toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${((x - 0.5) * 11).toFixed(2)}deg`);
    el.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-o", "1");
  };
  const leave = () => {
    const el = card.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
    el.style.setProperty("--glare-o", "0");
  };
  return (
    <div className="tilt-scene h-full">
      <div
        ref={card}
        className={cn("tilt-card relative h-full", className)}
        onPointerMove={move}
        onPointerLeave={leave}
      >
        {children}
        <span aria-hidden className="tilt-glare" />
      </div>
    </div>
  );
}
