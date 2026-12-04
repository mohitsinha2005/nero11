import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { tokenColor } from "./scene-colors";

type Palette = { primary: THREE.Color; accent: THREE.Color; neutral: THREE.Color };
function NeuralFabric({
  palette,
  motion,
  onReady,
}: {
  palette: Palette;
  motion: boolean;
  onReady: () => void;
}) {
  const field = useRef<THREE.Group>(null),
    packets = useRef<THREE.Points>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const ready = useRef(false);
  const { lines, curves, particles, grid } = useMemo(() => {
    const curves = Array.from(
      { length: 12 },
      (_, i) =>
        new THREE.CatmullRomCurve3(
          Array.from(
            { length: 9 },
            (_, j) =>
              new THREE.Vector3(
                -24 + j * 6,
                -3.5 + Math.sin(j * 0.65 + i * 0.13) * 2.2 + i * 0.18,
                -6 - i * 0.28 + Math.cos(j * 0.7) * 2,
              ),
          ),
        ),
    );
    const segments: number[] = [];
    curves.forEach((curve) => {
      const points = curve.getPoints(100);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        if (a && b) segments.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    });
    const lines = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(segments, 3),
    );
    const particles = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(12 * 5 * 3), 3),
    );
    const gridPoints: number[] = [];
    for (let x = -22; x <= 22; x += 2)
      for (let z = -18; z <= 2; z += 2) gridPoints.push(x, -5.5, z);
    const grid = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(gridPoints, 3),
    );
    return { lines, curves, particles, grid };
  }, []);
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
      lines.dispose();
      particles.dispose();
      grid.dispose();
    },
    [lines, particles, grid],
  );
  useFrame(({ clock, camera }, delta) => {
    const time = motion ? clock.elapsedTime : 0;
    const attribute = particles.getAttribute("position");
    curves.forEach((curve, i) => {
      for (let j = 0; j < 5; j++) {
        const point = curve.getPointAt((time * (0.024 + i * 0.001) + j / 5 + i * 0.031) % 1);
        attribute.setXYZ(i * 5 + j, point.x, point.y, point.z);
      }
    });
    attribute.needsUpdate = true;
    if (motion && field.current) {
      field.current.rotation.z = Math.sin(time * 0.09) * 0.045;
      field.current.position.y = Math.sin(time * 0.2) * 0.3;
      const damping = 1 - Math.exp(-2 * Math.min(delta, 0.05));
      camera.position.x += (pointer.current.x * 0.65 - camera.position.x) * damping;
      camera.position.y += (-pointer.current.y * 0.4 - camera.position.y) * damping;
      camera.lookAt(0, -0.8, -5);
    }
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });
  return (
    <group ref={field}>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={palette.primary} transparent opacity={0.3} depthWrite={false} />
      </lineSegments>
      <points ref={packets} geometry={particles}>
        <pointsMaterial
          color={palette.accent}
          size={0.085}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </points>
      <points geometry={grid}>
        <pointsMaterial
          color={palette.neutral}
          size={0.025}
          transparent
          opacity={0.26}
          depthWrite={false}
        />
      </points>
      <group position={[10, 3, -9]} rotation={[0.5, 0.6, 0.2]}>
        {[1.3, 2.1, 2.9].map((size) => (
          <mesh key={size} rotation={[size * 0.2, size * 0.3, 0]}>
            <octahedronGeometry args={[size, 0]} />
            <meshBasicMaterial color={palette.primary} wireframe transparent opacity={0.24} />
          </mesh>
        ))}
      </group>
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
          <NeuralFabric
            palette={palette}
            motion={motion}
            onReady={() => wrapper.current?.setAttribute("data-scene-ready", "true")}
          />
        </Canvas>
      )}
    </div>
  );
}
