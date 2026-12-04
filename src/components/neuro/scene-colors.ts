import * as THREE from "three";

/** Resolves a CSS colour token (e.g. "--scene-primary") to a three.js colour. Browser only. */
export function tokenColor(token: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return new THREE.Color();
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  context.fillRect(0, 0, 1, 1);
  const p = context.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(
    (p[0] ?? 0) / 255,
    (p[1] ?? 0) / 255,
    (p[2] ?? 0) / 255,
    THREE.SRGBColorSpace,
  );
}

/** Soft radial sprite used for additive glows. */
export function glowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const g = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.18, "rgba(255,255,255,0.75)");
    g.addColorStop(0.45, "rgba(255,255,255,0.18)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = g;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
