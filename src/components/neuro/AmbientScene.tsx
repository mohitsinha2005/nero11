import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture, tokenColor } from "./scene-colors";

type Palette = {
  primary: THREE.Color;
  accent: THREE.Color;
  warm: THREE.Color;
  rose: THREE.Color;
  neutral: THREE.Color;
};

const NEURONS = 120;
const CLUSTERS = 8;
const SIGNALS = 80;
const LINKS_PER_NEURON = 3;
const MAX_LINK = 7.5;
const DRIFT = 0.045; // radians of slow sway
const SIGNAL_SPEED = 0.16; // links per second

/** Small seeded generator so the network has the same shape on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A network of neurons grouped in clusters, joined by synapses that carry signal pulses. */
function NeuralNetwork({
  palette,
  motion,
  onReady,
}: {
  palette: Palette;
  motion: boolean;
  onReady: () => void;
}) {
  const field = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const ready = useRef(false);
  const glow = useMemo(() => glowTexture(), []);

  const { neurons, synapses, signals, links, points } = useMemo(() => {
    const rand = seeded(7);
    const centres = Array.from(
      { length: CLUSTERS },
      (_, i) =>
        new THREE.Vector3(
          -19 + (i / (CLUSTERS - 1)) * 38 + (rand() - 0.5) * 4,
          (rand() - 0.5) * 12,
          -5 - rand() * 9,
        ),
    );
    const points = Array.from({ length: NEURONS }, (_, i) => {
      const c = centres[i % CLUSTERS] ?? new THREE.Vector3();
      const spread = () => (rand() + rand() + rand() - 1.5) * 4.6;
      return new THREE.Vector3(c.x + spread(), c.y + spread() * 0.8, c.z + spread() * 0.6);
    });
    const links: [number, number][] = [];
    const seen = new Set<string>();
    points.forEach((p, i) => {
      points
        .map((q, j) => ({ j, d: p.distanceTo(q) }))
        .filter((n) => n.j !== i && n.d < MAX_LINK)
        .sort((a, b) => a.d - b.d)
        .slice(0, LINKS_PER_NEURON)
        .forEach(({ j }) => {
          const key = i < j ? `${i}-${j}` : `${j}-${i}`;
          if (!seen.has(key)) {
            seen.add(key);
            links.push([i, j]);
          }
        });
    });
    // Far neurons fade towards the background so the network has depth without fog.
    const depth = (z: number) => THREE.MathUtils.clamp(1 - (-z - 3) / 16, 0.25, 1);
    // Each cluster has its own hue, so the network reads as several regions working together.
    const hues = [palette.primary, palette.accent, palette.primary, palette.rose, palette.warm];
    const hue = (i: number) => hues[(i % CLUSTERS) % hues.length] ?? palette.primary;
    const nodePos: number[] = [];
    const nodeCol: number[] = [];
    points.forEach((p, i) => {
      const c = hue(i).clone().multiplyScalar(depth(p.z));
      nodePos.push(p.x, p.y, p.z);
      nodeCol.push(c.r, c.g, c.b);
    });
    const linePos: number[] = [];
    const lineCol: number[] = [];
    links.forEach(([a, b]) => {
      [a, b].forEach((index) => {
        const p = points[index];
        if (!p) return;
        const c = hue(index)
          .clone()
          .multiplyScalar(depth(p.z) * 0.8);
        linePos.push(p.x, p.y, p.z);
        lineCol.push(c.r, c.g, c.b);
      });
    });
    const attribute = (values: number[]) => new THREE.Float32BufferAttribute(values, 3);
    const neurons = new THREE.BufferGeometry()
      .setAttribute("position", attribute(nodePos))
      .setAttribute("color", attribute(nodeCol));
    const synapses = new THREE.BufferGeometry()
      .setAttribute("position", attribute(linePos))
      .setAttribute("color", attribute(lineCol));
    const signals = new THREE.BufferGeometry().setAttribute(
      "position",
      attribute(new Array<number>(SIGNALS * 3).fill(0)),
    );
    return { neurons, synapses, signals, links, points };
  }, [palette]);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      pointer.current = {
        x: (event.clientX / innerWidth) * 2 - 1,
        y: (event.clientY / innerHeight) * 2 - 1,
      };
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  useEffect(
    () => () => {
      neurons.dispose();
      synapses.dispose();
      signals.dispose();
    },
    [neurons, synapses, signals],
  );
  useEffect(() => () => glow.dispose(), [glow]);

  useFrame(({ clock, camera }, delta) => {
    const time = motion ? clock.elapsedTime : 0;
    const attribute = signals.getAttribute("position");
    for (let i = 0; i < SIGNALS; i++) {
      // Each pulse crosses one synapse, then hops to another one.
      const travel = time * SIGNAL_SPEED * (0.7 + (i % 7) * 0.1) + i * 0.37;
      const hop = Math.floor(travel);
      const link = links[(i * 13 + hop * 29) % links.length];
      const a = link && points[link[0]];
      const b = link && points[link[1]];
      if (!a || !b) continue;
      const u = travel - hop;
      attribute.setXYZ(i, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
    }
    attribute.needsUpdate = true;
    if (motion && field.current) {
      field.current.rotation.y = Math.sin(time * 0.07) * DRIFT;
      field.current.rotation.x = Math.cos(time * 0.05) * DRIFT * 0.5;
      const damping = 1 - Math.exp(-2 * Math.min(delta, 0.05));
      camera.position.x += (pointer.current.x * 0.8 - camera.position.x) * damping;
      camera.position.y += (-pointer.current.y * 0.5 - camera.position.y) * damping;
      camera.lookAt(0, 0, -8);
    }
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <group ref={field}>
      <lineSegments geometry={synapses}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.34}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <points geometry={neurons}>
        <pointsMaterial
          map={glow}
          vertexColors
          size={0.75}
          sizeAttenuation
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <points geometry={signals}>
        <pointsMaterial
          map={glow}
          color={palette.neutral}
          size={0.38}
          sizeAttenuation
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

export default function AmbientScene({ motion = true }: { motion?: boolean }) {
  const [palette, setPalette] = useState<Palette | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setPalette({
      primary: tokenColor("--scene-primary"),
      accent: tokenColor("--scene-accent"),
      warm: tokenColor("--scene-warm"),
      rose: tokenColor("--scene-rose"),
      neutral: tokenColor("--scene-neutral"),
    });
  }, []);
  return (
    <div ref={wrapper} className="h-full w-full" data-background-scene>
      {palette && (
        <Canvas
          camera={{ position: [0, 0, 14], fov: 50 }}
          dpr={[1, 1.5]}
          frameloop={motion ? "always" : "demand"}
          gl={{ antialias: true, alpha: true }}
        >
          <NeuralNetwork
            palette={palette}
            motion={motion}
            onReady={() => wrapper.current?.setAttribute("data-scene-ready", "true")}
          />
        </Canvas>
      )}
    </div>
  );
}
