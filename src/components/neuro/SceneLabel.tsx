import { useEffect, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Text label drawn as a sprite inside the canvas. It keeps a steady on-screen size and, unlike a
 * DOM overlay, leaves nothing behind in the page when the scene unmounts.
 */
export function SceneLabel({
  text,
  position,
  color = "#ffffff",
  opacity = 0.9,
  px = 24,
  parentScale = 1,
  anchor = "center",
}: {
  text: string;
  position: [number, number, number];
  color?: THREE.ColorRepresentation;
  opacity?: number;
  /** Height of the label box in screen pixels (the text is about half of it). */
  px?: number;
  /** Scale of the group the label sits in, so its size on screen stays the same. */
  parentScale?: number;
  anchor?: "center" | "left";
}) {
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
      const content = text.toUpperCase();
      const spaced = (c: CanvasRenderingContext2D) => {
        c.font = font;
        c.letterSpacing = "5px";
      };
      spaced(context);
      canvas.width = Math.ceil(context.measureText(content).width) + 24;
      canvas.height = 64;
      spaced(context);
      context.textBaseline = "middle";
      context.fillStyle = "#fff";
      context.fillText(content, 12, 34);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      setLabel({ texture, aspect: canvas.width / canvas.height });
    };
    document.fonts.load(font).then(draw, draw);
    return () => {
      cancelled = true;
      texture?.dispose();
    };
  }, [text]);
  if (!label) return null;
  const height = (px * viewport.height) / size.height / parentScale;
  return (
    <sprite
      position={position}
      scale={[height * label.aspect, height, 1]}
      center={anchor === "left" ? [0, 0.5] : [0.5, 0.5]}
    >
      <spriteMaterial
        map={label.texture}
        color={color}
        transparent
        depthWrite={false}
        depthTest={false}
        opacity={opacity}
      />
    </sprite>
  );
}
