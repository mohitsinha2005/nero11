import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture, tokenColor } from "./scene-colors";

const SHELL_NODES = 150; // neurons on the outer surface
const CORE_NODES = 36; // neurons on the inner layer
const SHELL_RADIUS = 3.2;
const CORE_RADIUS = 1.5;
const LINKS_PER_NODE = 3;
const PULSES = 48; // signals travelling along the links
const START_Z = 9.5;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Evenly spread points on a sphere, slightly uneven so it reads as organic rather than a mesh. */
function sphereNodes(count: number, radius: number, rand: () => number) {
  const nodes: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const ring = Math.sqrt(1 - y * y);
    const angle = i * golden;
    const r = radius * (0.9 + rand() * 0.2);
    nodes.push(new THREE.Vector3(Math.cos(angle) * ring * r, y * r, Math.sin(angle) * ring * r));
  }
  return nodes;
}

type Link = { a: THREE.Vector3; b: THREE.Vector3 };

function buildNetwork() {
  const rand = seeded(7);
  const nodes = [
    ...sphereNodes(SHELL_NODES, SHELL_RADIUS, rand),
    ...sphereNodes(CORE_NODES, CORE_RADIUS, rand),
  ];
  const seen = new Set<string>();
  const links: Link[] = [];
  nodes.forEach((node, i) => {
    const nearest = nodes
      .map((other, j) => ({ j, d: node.distanceToSquared(other) }))
      .filter((n) => n.j !== i)
      .sort((x, y) => x.d - y.d)
      .slice(0, LINKS_PER_NODE);
    for (const { j } of nearest) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      const other = nodes[j];
      if (seen.has(key) || !other) continue;
      seen.add(key);
      links.push({ a: node, b: other });
    }
  });
  // Links appear in a sweep from one side to the other, so the network visibly forms.
  links.sort((x, y) => x.a.x + x.b.x - (y.a.x + y.b.x));
  const pulses = Array.from({ length: PULSES }, () => ({
    link: Math.floor(rand() * links.length),
    offset: rand(),
    speed: 0.5 + rand() * 0.7,
  }));
  return { nodes, links, pulses, rand };
}

/** A neural network that forms, fires signals and is then entered by the camera. */
function Network({
  colors,
  seconds,
  onReady,
}: {
  colors: THREE.Color[];
  seconds: number;
  onReady: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const ready = useRef(false);
  const aspect = useThree((state) => state.viewport.aspect);
  const glow = useMemo(() => glowTexture(), []);
  const network = useMemo(() => buildNetwork(), []);

  const [primary, accent, rose, warm, neutral] = colors;

  const nodeGeometry = useMemo(() => {
    const position: number[] = [];
    const color: number[] = [];
    network.nodes.forEach((node, i) => {
      position.push(node.x, node.y, node.z);
      // Mostly calm neutral and indigo; a few accent neurons.
      const c =
        (i % 11 === 0 ? accent : i % 17 === 0 ? warm : i % 3 === 0 ? neutral : primary) ??
        new THREE.Color();
      color.push(c.r, c.g, c.b);
    });
    return new THREE.BufferGeometry()
      .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
      .setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  }, [network, primary, accent, warm, neutral]);

  const linkGeometry = useMemo(() => {
    const position: number[] = [];
    for (const { a, b } of network.links) position.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const geometry = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(position, 3),
    );
    geometry.setDrawRange(0, 0);
    return geometry;
  }, [network]);

  const pulseGeometry = useMemo(() => {
    const color: number[] = [];
    network.pulses.forEach((_, i) => {
      const c = (i % 5 === 0 ? rose : i % 3 === 0 ? warm : accent) ?? new THREE.Color();
      color.push(c.r, c.g, c.b);
    });
    return new THREE.BufferGeometry()
      .setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(PULSES * 3), 3))
      .setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  }, [network, accent, rose, warm]);

  useEffect(() => () => nodeGeometry.dispose(), [nodeGeometry]);
  useEffect(() => () => linkGeometry.dispose(), [linkGeometry]);
  useEffect(() => () => pulseGeometry.dispose(), [pulseGeometry]);
  useEffect(() => () => glow.dispose(), [glow]);

  useFrame(({ clock, camera }, delta) => {
    const progress = Math.min(clock.elapsedTime / seconds, 1);
    const eased = progress * progress * (3 - 2 * progress);

    // The links draw in over the first 45% of the intro.
    const formed = Math.min(progress / 0.45, 1);
    linkGeometry.setDrawRange(0, Math.floor(formed * network.links.length) * 2);

    const attribute = pulseGeometry.getAttribute("position");
    network.pulses.forEach((pulse, i) => {
      const link = network.links[pulse.link];
      if (!link) return;
      const t = (pulse.offset + clock.elapsedTime * pulse.speed) % 1;
      attribute.setXYZ(
        i,
        link.a.x + (link.b.x - link.a.x) * t,
        link.a.y + (link.b.y - link.a.y) * t,
        link.a.z + (link.b.z - link.a.z) * t,
      );
    });
    attribute.needsUpdate = true;
    pulseGeometry.setDrawRange(0, Math.floor(formed * PULSES));

    if (group.current) {
      group.current.rotation.y += Math.min(delta, 0.05) * 0.35;
      // Narrow screens get a smaller network so it is not cropped at the sides.
      group.current.scale.setScalar(Math.min(1, aspect * 1.5));
    }
    // A slow approach, then a final push through the surface: entering the network.
    camera.position.z = START_Z - 4.5 * eased - 4 * Math.pow(eased, 5);

    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <group ref={group} rotation={[0.28, 0, 0.12]}>
      <lineSegments geometry={linkGeometry}>
        <lineBasicMaterial
          color={primary ?? "white"}
          transparent
          opacity={0.38}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <points geometry={nodeGeometry}>
        <pointsMaterial
          map={glow}
          vertexColors
          size={0.26}
          sizeAttenuation
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <points geometry={pulseGeometry}>
        <pointsMaterial
          map={glow}
          vertexColors
          size={0.42}
          sizeAttenuation
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

export default function IntroScene({ seconds, onReady }: { seconds: number; onReady: () => void }) {
  const [colors, setColors] = useState<THREE.Color[] | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setColors(
      [
        "--scene-primary",
        "--scene-accent",
        "--scene-rose",
        "--scene-warm",
        "--scene-neutral",
      ].map(tokenColor),
    );
  }, []);
  return (
    <div ref={wrapper} className="h-full w-full" data-intro-scene>
      {colors && (
        <Canvas
          camera={{ position: [0, 0, START_Z], fov: 55 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
        >
          <Network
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
