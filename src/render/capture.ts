import { Color, PerspectiveCamera, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three';

/**
 * Still pictures of the bouquet at any size, rendered off-screen. The stage
 * registers a capturer while it is mounted; keepsakes ask it for a canvas.
 */

/** Points a fresh camera at the bouquet for the given aspect (width / height). */
export type AimCamera = (camera: PerspectiveCamera, aspect: number) => void;

type Capturer = (width: number, height: number) => HTMLCanvasElement;

let current: Capturer | null = null;

/** Called by the stage; returns the unregister function. */
export function registerCapturer(fn: Capturer): () => void {
  current = fn;
  return () => {
    if (current === fn) current = null;
  };
}

/** A width × height picture of the bouquet as it is now, framed whole, on black; null with no stage. */
export function captureBouquet(width: number, height: number): HTMLCanvasElement | null {
  return current?.(width, height) ?? null;
}

/**
 * Render the scene once into an off-screen target (4× multisampled) and copy
 * it into a 2D canvas. The visible canvas is not touched.
 */
export function renderStill(
  gl: WebGLRenderer,
  scene: Scene,
  fov: number,
  aim: AimCamera,
  width: number,
  height: number,
): HTMLCanvasElement {
  const max = gl.capabilities.maxTextureSize;
  const k = Math.min(1, max / Math.max(width, height));
  const w = Math.floor(width * k);
  const h = Math.floor(height * k);

  const camera = new PerspectiveCamera(fov, w / h, 0.5, 1000);
  aim(camera, w / h);
  camera.updateProjectionMatrix();

  const target = new WebGLRenderTarget(w, h, { samples: Math.min(4, gl.capabilities.maxSamples) });
  const prevTarget = gl.getRenderTarget();
  const prevColor = gl.getClearColor(new Color());
  const prevAlpha = gl.getClearAlpha();
  const pixels = new Uint8Array(w * h * 4);
  try {
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 1);
    gl.clear();
    gl.render(scene, camera);
    gl.readRenderTargetPixels(target, 0, 0, w, h, pixels);
  } finally {
    gl.setRenderTarget(prevTarget);
    gl.setClearColor(prevColor, prevAlpha);
    target.dispose();
  }

  // WebGL rows run bottom-up; canvas rows top-down. Every pixel is opaque on the black.
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  const image = ctx.createImageData(w, h);
  const row = w * 4;
  for (let y = 0; y < h; y++) {
    image.data.set(pixels.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  }
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  ctx.putImageData(image, 0, 0);
  return canvas;
}
