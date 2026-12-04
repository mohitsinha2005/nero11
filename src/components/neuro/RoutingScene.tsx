import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Html } from "@react-three/drei";
import * as THREE from "three";

/** Three routing lanes from the brief: easy (small model), moderate (RAG + medium), high-risk (multi-model + verify).
 *  Packet travel time is proportional to the brief's latencies (120 ms / 600 ms / 2.5 s). */
const LANES = [
  { name: "Easy · 120 ms", color: "#4fd69c", y: 1.9, stops: ["Small model"], period: 1.2 },
  {
    name: "Moderate · 600 ms",
    color: "#5b8cff",
    y: 0,
    stops: ["RAG", "Medium model"],
    period: 3.2,
  },
  {
    name: "High-risk · 2.5 s",
    color: "#ff6a3d",
    y: -1.9,
    stops: ["RAG", "Model A", "Model B", "Verifier"],
    period: 7,
  },
];

function Lane({ lane, index }: { lane: (typeof LANES)[number]; index: number }) {
  const curve = useMemo(() => {
    const pts = [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-4, lane.y * 0.6, 0.5)];
    lane.stops.forEach((_, i) => {
      const x = -2.5 + (i + 0.5) * (6 / lane.stops.length);
      pts.push(new THREE.Vector3(x, lane.y, Math.sin(i + index) * 0.6));
    });
    pts.push(new THREE.Vector3(4.6, lane.y * 0.6, 0.3), new THREE.Vector3(6, 0, 0));
    return new THREE.CatmullRomCurve3(pts);
  }, [lane, index]);
  const tube = useMemo(() => new THREE.TubeGeometry(curve, 120, 0.025, 8, false), [curve]);
  const packets = useRef<THREE.Mesh[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    packets.current.forEach((m, i) => {
      if (!m) return;
      const u = (t / lane.period + i / 3) % 1;
      m.position.copy(curve.getPointAt(u));
      m.scale.setScalar(0.8 + Math.sin(t * 6 + i) * 0.2);
    });
  });
  const stopPts = lane.stops.map((_, i) => curve.points[i + 2]!);
  return (
    <group>
      <mesh geometry={tube}>
        <meshStandardMaterial
          color={lane.color}
          emissive={lane.color}
          emissiveIntensity={0.4}
          transparent
          opacity={0.55}
        />
      </mesh>
      {stopPts.map((p, i) => (
        <Float key={i} speed={2} floatIntensity={0.4} rotationIntensity={0.6}>
          <mesh position={p}>
            <icosahedronGeometry args={[0.28, 0]} />
            <meshStandardMaterial
              color={lane.color}
              emissive={lane.color}
              emissiveIntensity={0.35}
              flatShading
              metalness={0.3}
              roughness={0.35}
            />
            <Html
              center
              distanceFactor={9}
              position={[0, 0.55, 0]}
              style={{ pointerEvents: "none" }}
            >
              <span className="whitespace-nowrap rounded-md border border-border bg-background/80 px-2 py-0.5 font-mono text-[10px] text-foreground">
                {lane.stops[i]}
              </span>
            </Html>
          </mesh>
        </Float>
      ))}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) packets.current[i] = m;
          }}
        >
          <sphereGeometry args={[0.09, 16, 16]} />
          <meshBasicMaterial color={lane.color} toneMapped={false} />
        </mesh>
      ))}
      <Html
        position={[-5.4, lane.y * 0.7 + 0.45, 0]}
        distanceFactor={9}
        style={{ pointerEvents: "none" }}
      >
        <span
          className="whitespace-nowrap font-mono text-[11px] font-semibold"
          style={{ color: lane.color }}
        >
          {lane.name}
        </span>
      </Html>
    </group>
  );
}

function Hub({ x, label }: { x: number; label: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, d) => {
    if (ref.current) {
      ref.current.rotation.x += d * 0.6;
      ref.current.rotation.y += d * 0.8;
    }
  });
  return (
    <mesh ref={ref} position={[x, 0, 0]}>
      <octahedronGeometry args={[0.45, 0]} />
      <meshStandardMaterial color="#e8ecf5" emissive="#5b8cff" emissiveIntensity={0.25} wireframe />
      <Html center distanceFactor={9} position={[0, -0.8, 0]} style={{ pointerEvents: "none" }}>
        <span className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
          {label}
        </span>
      </Html>
    </mesh>
  );
}

function Rig() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ pointer }, d) => {
    if (!g.current) return;
    const k = 1 - Math.exp(-3 * Math.min(d, 0.05));
    g.current.rotation.y += (pointer.x * 0.35 - g.current.rotation.y) * k;
    g.current.rotation.x += (-pointer.y * 0.2 - g.current.rotation.x) * k;
  });
  return (
    <group ref={g}>
      <Hub x={-6} label="Complexity estimator" />
      <Hub x={6} label="Confidence check" />
      {LANES.map((l, i) => (
        <Lane key={l.name} lane={l} index={i} />
      ))}
    </group>
  );
}

export default function RoutingScene() {
  return (
    <div data-scene-ready className="h-full w-full">
      <Canvas
        camera={{ position: [0, 0, 7.2], fov: 50 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.5} />
        <pointLight position={[0, 4, 6]} intensity={40} color="#ffffff" />
        <pointLight position={[-6, -3, 3]} intensity={20} color="#5b8cff" />
        <Rig />
      </Canvas>
    </div>
  );
}
