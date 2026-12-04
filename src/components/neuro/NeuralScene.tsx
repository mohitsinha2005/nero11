import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture, tokenColor } from "./scene-colors";

/**
 * Hero scene: the adaptive pipeline from the brief, drawn as one living graph.
 * Input -> Complexity estimator -> Mini / Mid / Pro (+ RAG, tools, verifier) -> Confidence check
 * -> stop, or escalate back to the Pro tier. Packet mix and speeds are illustrative.
 */
type Palette = {
  primary: THREE.Color;
  accent: THREE.Color;
  neutral: THREE.Color;
  success: THREE.Color;
};
type Tone = keyof Palette;

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const INPUT = V(-5.4, 0);
const CORE = V(-2.6, 0);
const CHECK = V(5.1, 0);
const SAMPLES = 180;
/** Current graph scale, shared with labels so their text keeps its pixel size. */
const LAYOUT = { scale: 1 };

const TIERS: {
  label: string;
  pos: THREE.Vector3;
  r: number;
  tone: Tone;
  packets: number;
  period: number;
}[] = [
  {
    label: "Mini · 1.5B",
    pos: V(1.7, 2.55, 0.7),
    r: 0.34,
    tone: "success",
    packets: 14,
    period: 3.4,
  },
  { label: "Mid · 8B", pos: V(2.0, 0, 0), r: 0.52, tone: "primary", packets: 8, period: 5.6 },
  { label: "Pro · 70B", pos: V(1.7, -2.75, -0.7), r: 0.8, tone: "accent", packets: 5, period: 9 },
];

function bend(a: THREE.Vector3, b: THREE.Vector3, reach: number) {
  return new THREE.CubicBezierCurve3(a, a.clone().add(V(reach, 0)), b.clone().sub(V(reach, 0)), b);
}

function buildRoutes() {
  const routes = TIERS.map((tier, i) => {
    const out = bend(CORE, tier.pos, 1.9);
    const back = bend(tier.pos, CHECK, 1.5);
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(new THREE.LineCurve3(INPUT, CORE));
    path.add(out);
    path.add(back);
    return { ...tier, out, back, path, phase: i * 0.37 };
  });
  const pro = TIERS[2]?.pos ?? V(0, 0);
  const escalate = new THREE.CubicBezierCurve3(
    CHECK,
    V(5.7, -3.3, 0.5),
    V(3.9, -4.5, -0.2),
    pro.clone().add(V(0.35, -0.95)),
  );
  return { routes, escalate };
}

function Label({
  position,
  children,
  strong = false,
}: {
  position: [number, number, number];
  children: string;
  strong?: boolean;
}) {
  // Drawn as a sprite (not DOM) so it stays inside the canvas and keeps a steady on-screen size.
  const { size, viewport } = useThree();
  const [label, setLabel] = useState<{ texture: THREE.CanvasTexture; aspect: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    let texture: THREE.CanvasTexture | null = null;
    const font = '600 30px "JetBrains Mono", ui-monospace, monospace';
    const draw = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) return;
      const text = children.toUpperCase();
      const spaced = (c: CanvasRenderingContext2D) => {
        c.font = font;
        c.letterSpacing = "5px";
      };
      spaced(context);
      canvas.width = Math.ceil(context.measureText(text).width) + 24;
      canvas.height = 64;
      spaced(context);
      context.textBaseline = "middle";
      context.fillStyle = "#fff";
      context.fillText(text, 12, 34);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      setLabel({ texture, aspect: canvas.width / canvas.height });
    };
    document.fonts.load(font).then(draw, draw);
    return () => {
      cancelled = true;
      texture?.dispose();
    };
  }, [children]);
  const compact = size.width < 560;
  // Small screens keep only the main stage names so nothing overlaps.
  if (!label || (compact && !strong)) return null;
  const height = ((compact ? 18 : 24) * viewport.height) / size.height / LAYOUT.scale;
  return (
    <sprite position={position} scale={[height * label.aspect, height, 1]}>
      <spriteMaterial
        map={label.texture}
        transparent
        depthWrite={false}
        depthTest={false}
        opacity={strong ? 0.95 : 0.6}
      />
    </sprite>
  );
}

function Glow({
  map,
  color,
  size,
  opacity = 0.5,
}: {
  map: THREE.Texture;
  color: THREE.Color;
  size: number;
  opacity?: number;
}) {
  return (
    <sprite scale={[size, size, 1]}>
      <spriteMaterial
        map={map}
        color={color}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        transparent
        opacity={opacity}
      />
    </sprite>
  );
}

function Graph({
  palette,
  motion,
  onReady,
}: {
  palette: Palette;
  motion: boolean;
  onReady: () => void;
}) {
  const { viewport, size } = useThree();
  const compact = size.width < 560;
  const scale = THREE.MathUtils.clamp(viewport.width / 13.8, 0.45, 1.05);
  LAYOUT.scale = scale;
  const root = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const gauge = useRef<THREE.Mesh>(null);
  const spinners = useRef<(THREE.Object3D | null)[]>([]);
  const time = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const ready = useRef(false);

  const glow = useMemo(glowTexture, []);
  const { routes, escalate } = useMemo(buildRoutes, []);

  const lanes = useMemo(() => {
    const all = [
      ...routes.map((r) => ({
        pts: r.path.getSpacedPoints(SAMPLES - 1),
        count: r.packets,
        period: r.period,
        phase: r.phase,
        color: palette[r.tone],
      })),
      {
        pts: escalate.getSpacedPoints(SAMPLES - 1),
        count: 3,
        period: 4.2,
        phase: 0.2,
        color: palette.accent,
      },
    ];
    const total = all.reduce((n, l) => n + l.count, 0);
    const colors = new Float32Array(total * 3);
    let k = 0;
    for (const lane of all)
      for (let j = 0; j < lane.count; j++) {
        colors[k * 3] = lane.color.r;
        colors[k * 3 + 1] = lane.color.g;
        colors[k * 3 + 2] = lane.color.b;
        k++;
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return { all, geometry };
  }, [routes, escalate, palette]);

  const tubes = useMemo(
    () => [
      ...routes.map((r) => ({
        geometry: new THREE.TubeGeometry(r.path, 160, 0.016, 6, false),
        color: palette[r.tone],
        opacity: 0.5,
      })),
      {
        geometry: new THREE.TubeGeometry(escalate, 60, 0.012, 6, false),
        color: palette.accent,
        opacity: 0.32,
      },
    ],
    [routes, escalate, palette],
  );

  const chips = useMemo(() => {
    const mid = routes[1];
    const pro = routes[2];
    if (!mid || !pro) return [];
    return [
      { label: "RAG", pos: mid.out.getPointAt(0.5) },
      { label: "Tools", pos: pro.out.getPointAt(0.52) },
      { label: "Verifier", pos: pro.back.getPointAt(0.5) },
    ];
  }, [routes]);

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
      glow.dispose();
      lanes.geometry.dispose();
      tubes.forEach((t) => t.geometry.dispose());
    },
    [glow, lanes, tubes],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (motion) time.current += dt;
    const t = time.current;

    const attribute = lanes.geometry.getAttribute("position");
    let k = 0;
    for (const lane of lanes.all) {
      for (let j = 0; j < lane.count; j++) {
        const u = (t / lane.period + j / lane.count + lane.phase) % 1;
        const f = u * (SAMPLES - 1);
        const i0 = Math.floor(f);
        const a = lane.pts[i0];
        const b = lane.pts[Math.min(i0 + 1, SAMPLES - 1)];
        if (a && b) {
          const m = f - i0;
          attribute.setXYZ(k, a.x + (b.x - a.x) * m, a.y + (b.y - a.y) * m, a.z + (b.z - a.z) * m);
        }
        k++;
      }
    }
    attribute.needsUpdate = true;

    spinners.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.rotation.x = t * 0.25 * (i % 2 ? 1 : -1) + i;
      mesh.rotation.y = t * 0.35 + i * 1.7;
    });
    rings.current?.children.forEach((ring, i) => {
      ring.rotation.x = t * (0.45 + i * 0.18) + i * 1.1;
      ring.rotation.y = t * (0.3 + i * 0.12) + i * 0.6;
    });
    if (gauge.current) gauge.current.rotation.z = Math.PI / 2 + Math.sin(t * 0.8) * 0.25;

    if (root.current) {
      const ease = 1 - Math.exp(-2.5 * dt);
      const targetY = -0.3 + (motion ? pointer.current.x * 0.2 + Math.sin(t * 0.22) * 0.06 : 0);
      const targetX = 0.1 + (motion ? -pointer.current.y * 0.1 : 0);
      root.current.rotation.y += (targetY - root.current.rotation.y) * (ready.current ? ease : 1);
      root.current.rotation.x += (targetX - root.current.rotation.x) * (ready.current ? ease : 1);
      root.current.position.y = Math.sin(t * 0.5) * 0.12;
    }
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  const spin = (i: number) => (mesh: THREE.Object3D | null) => {
    spinners.current[i] = mesh;
  };

  return (
    <group ref={root} scale={scale}>
      {tubes.map((tube, i) => (
        <mesh key={i} geometry={tube.geometry}>
          <meshBasicMaterial
            color={tube.color}
            transparent
            opacity={tube.opacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      <points geometry={lanes.geometry}>
        <pointsMaterial
          map={glow}
          vertexColors
          size={0.5}
          sizeAttenuation
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Input */}
      <group position={INPUT}>
        <Glow map={glow} color={palette.neutral} size={1.6} opacity={0.45} />
        <mesh>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshStandardMaterial
            color={palette.neutral}
            emissive={palette.neutral}
            emissiveIntensity={0.7}
          />
        </mesh>
        <mesh ref={spin(0)}>
          <torusGeometry args={[0.42, 0.012, 8, 48]} />
          <meshBasicMaterial color={palette.neutral} transparent opacity={0.6} />
        </mesh>
        <Label position={[0, -0.85, 0]}>Input</Label>
      </group>

      {/* Complexity estimator */}
      <group position={CORE}>
        <Glow map={glow} color={palette.primary} size={4.6} opacity={0.4} />
        <mesh ref={spin(1)}>
          <icosahedronGeometry args={[0.62, 0]} />
          <meshStandardMaterial
            color={palette.primary}
            emissive={palette.primary}
            emissiveIntensity={0.55}
            metalness={0.5}
            roughness={0.25}
            flatShading
          />
        </mesh>
        <group ref={rings}>
          {[1.0, 1.22, 1.45].map((radius, i) => (
            <mesh key={radius}>
              <torusGeometry args={[radius, 0.012, 8, 96]} />
              <meshBasicMaterial
                color={i === 1 ? palette.accent : palette.primary}
                transparent
                opacity={0.55 - i * 0.12}
              />
            </mesh>
          ))}
        </group>
        <Label position={[0, -2.0, 0]} strong>
          Complexity estimator
        </Label>
      </group>

      {/* Model tiers */}
      {routes.map((tier, i) => (
        <group key={tier.label} position={tier.pos}>
          <Glow map={glow} color={palette[tier.tone]} size={tier.r * 5.2} opacity={0.42} />
          <mesh ref={spin(2 + i * 2)}>
            <icosahedronGeometry args={[tier.r, 1]} />
            <meshStandardMaterial
              color={palette[tier.tone]}
              emissive={palette[tier.tone]}
              emissiveIntensity={0.45}
              metalness={0.45}
              roughness={0.3}
              flatShading
            />
          </mesh>
          <mesh ref={spin(3 + i * 2)}>
            <icosahedronGeometry args={[tier.r * 1.5, 1]} />
            <meshBasicMaterial color={palette[tier.tone]} wireframe transparent opacity={0.22} />
          </mesh>
          <Label position={[0, -(tier.r * 1.5 + 0.45), 0]} strong>
            {tier.label}
          </Label>
        </group>
      ))}

      {/* Retrieval, tools and verification on the heavier paths */}
      {chips.map((chip, i) => (
        <group key={chip.label} position={chip.pos}>
          <mesh ref={spin(8 + i)}>
            <octahedronGeometry args={[0.17, 0]} />
            <meshStandardMaterial
              color={palette.neutral}
              emissive={palette.neutral}
              emissiveIntensity={0.5}
              flatShading
            />
          </mesh>
          <Label position={[0, 0.48, 0]}>{chip.label}</Label>
        </group>
      ))}

      {/* Confidence check */}
      <group position={CHECK}>
        <Glow map={glow} color={palette.success} size={2.8} opacity={0.4} />
        <mesh ref={gauge}>
          <torusGeometry args={[0.55, 0.05, 12, 64, Math.PI * 1.6]} />
          <meshStandardMaterial
            color={palette.success}
            emissive={palette.success}
            emissiveIntensity={0.7}
          />
        </mesh>
        <mesh ref={spin(11)}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color={palette.neutral}
            emissive={palette.neutral}
            emissiveIntensity={0.6}
            flatShading
          />
        </mesh>
        <Label position={[compact ? -1.1 : -0.2, 1.15, 0]} strong>
          Confidence check
        </Label>
      </group>
      <Label position={[4.55, -3.9, 0]}>Escalate</Label>
    </group>
  );
}

export default function NeuralScene() {
  const [palette, setPalette] = useState<Palette | null>(null);
  const [motion, setMotion] = useState(true);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPalette({
      primary: tokenColor("--scene-primary"),
      accent: tokenColor("--scene-accent"),
      neutral: tokenColor("--scene-neutral"),
      success: tokenColor("--success"),
    });
    setMotion(document.documentElement.dataset["motion"] !== "off");
    const update = (event: Event) => setMotion((event as CustomEvent<boolean>).detail);
    window.addEventListener("neuroroute:motion", update);
    return () => window.removeEventListener("neuroroute:motion", update);
  }, []);

  return (
    <div ref={wrapper} className="h-full w-full">
      {palette && (
        <Canvas
          camera={{ position: [0, 0.3, 13], fov: 42 }}
          dpr={[1, 1.75]}
          frameloop={motion ? "always" : "demand"}
          gl={{ antialias: true, alpha: true }}
        >
          <ambientLight intensity={0.7} />
          <pointLight position={[4, 6, 8]} intensity={90} />
          <pointLight position={[-6, -4, 5]} intensity={50} color={palette.accent} />
          <Graph
            palette={palette}
            motion={motion}
            onReady={() => wrapper.current?.setAttribute("data-hero-ready", "true")}
          />
        </Canvas>
      )}
    </div>
  );
}
