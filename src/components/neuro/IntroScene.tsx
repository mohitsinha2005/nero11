import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture, tokenColor } from "./scene-colors";

const SPARKS = 700;
const RINGS = 10;
const DEPTH = 70; // length of the tunnel
const RING_GAP = DEPTH / RINGS;
const CRUISE = 16; // units per second at the start
const WARP = 70; // units per second at the end
const ROLL = 0.7; // radians of camera roll over the whole flight

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A flight down a tunnel of signal sparks and gate rings into the glowing core. */
function Tunnel({
  colors,
  seconds,
  onReady,
}: {
  colors: THREE.Color[];
  seconds: number;
  onReady: () => void;
}) {
  const rings = useRef<THREE.Group>(null);
  const core = useRef<THREE.Sprite>(null);
  const shell = useRef<THREE.Mesh>(null);
  const ready = useRef(false);
  const glow = useMemo(() => glowTexture(), []);

  const sparks = useMemo(() => {
    const rand = seeded(11);
    const position: number[] = [];
    const color: number[] = [];
    for (let i = 0; i < SPARKS; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 2.4 + rand() * 7.5;
      position.push(Math.cos(angle) * radius, Math.sin(angle) * radius, -rand() * DEPTH);
      const c = colors[i % colors.length] ?? new THREE.Color();
      color.push(c.r, c.g, c.b);
    }
    return new THREE.BufferGeometry()
      .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
      .setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  }, [colors]);
  useEffect(() => () => sparks.dispose(), [sparks]);
  useEffect(() => () => glow.dispose(), [glow]);

  useFrame(({ clock, camera }, delta) => {
    const progress = Math.min(clock.elapsedTime / seconds, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const step = (CRUISE + (WARP - CRUISE) * eased) * Math.min(delta, 0.05);
    const attribute = sparks.getAttribute("position");
    for (let i = 0; i < SPARKS; i++) {
      const z = attribute.getZ(i) + step;
      attribute.setZ(i, z > 6 ? z - DEPTH : z);
    }
    attribute.needsUpdate = true;
    rings.current?.children.forEach((ring, i) => {
      ring.position.z += step;
      if (ring.position.z > 6) ring.position.z -= DEPTH;
      ring.rotation.z += (i % 2 === 0 ? 0.5 : -0.5) * Math.min(delta, 0.05);
    });
    camera.rotation.z = eased * ROLL;
    // The core grows until its light fills the view: that is the moment of entering.
    const grow = 3 + Math.pow(eased, 3) * 90;
    core.current?.scale.set(grow, grow, 1);
    if (shell.current) {
      shell.current.rotation.x += delta * 0.8;
      shell.current.rotation.y += delta * 1.1;
      shell.current.scale.setScalar(1 + eased * 2.4);
    }
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <>
      <points geometry={sparks}>
        <pointsMaterial
          map={glow}
          vertexColors
          size={0.5}
          sizeAttenuation
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <group ref={rings}>
        {Array.from({ length: RINGS }, (_, i) => (
          <mesh key={i} position={[0, 0, -i * RING_GAP]}>
            <torusGeometry args={[3.4 + (i % 3) * 0.5, 0.035, 8, i % 2 === 0 ? 6 : 72]} />
            <meshBasicMaterial
              color={colors[i % colors.length] ?? "white"}
              transparent
              opacity={0.85}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        ))}
      </group>
      <mesh ref={shell} position={[0, 0, -30]}>
        <icosahedronGeometry args={[1.5, 1]} />
        <meshBasicMaterial
          color={colors[1] ?? "white"}
          wireframe
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <sprite ref={core} position={[0, 0, -30]}>
        <spriteMaterial
          map={glow}
          color={colors[0] ?? "white"}
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
    </>
  );
}

export default function IntroScene({ seconds, onReady }: { seconds: number; onReady: () => void }) {
  const [colors, setColors] = useState<THREE.Color[] | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setColors(
      ["--scene-primary", "--scene-accent", "--scene-rose", "--scene-warm"].map(tokenColor),
    );
  }, []);
  return (
    <div ref={wrapper} className="h-full w-full" data-intro-scene>
      {colors && (
        <Canvas
          camera={{ position: [0, 0, 4], fov: 70 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
        >
          <Tunnel
            colors={colors}
            seconds={seconds}
            onReady={() => {
              wrapper.current?.setAttribute("data-intro-ready", "true");
              onReady();
            }}
          />
        </Canvas>
      )}
    </div>
  );
}
