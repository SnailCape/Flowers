/**
 * Zoom and pan over the framed bouquet, in units of the framed view: scale 1
 * shows the whole bouquet; x, y move the camera target in world units. Pan is
 * limited so the view never leaves the original frame, and returns to the
 * center as the zoom goes back to 1.
 */
export interface ZoomView {
  scale: number;
  x: number;
  y: number;
}

/** The framed (scale 1) view: half its height in world units, and its aspect. */
export interface Frame {
  readonly halfH: number;
  readonly aspect: number;
}

export const ZOOM = { min: 1, max: 8, step: 1.25 } as const;

export const createZoom = (): ZoomView => ({ scale: 1, x: 0, y: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keep the view inside the original frame. */
export function clampPan(v: ZoomView, f: Frame): ZoomView {
  const room = 1 - 1 / v.scale;
  const maxY = f.halfH * room;
  const maxX = f.halfH * f.aspect * room;
  return { scale: v.scale, x: clamp(v.x, -maxX, maxX), y: clamp(v.y, -maxY, maxY) };
}

/**
 * Zoom by `factor`, keeping the point under (nx, ny) in place. nx, ny are
 * normalized device coordinates (-1 … 1, y up).
 */
export function zoomAt(v: ZoomView, factor: number, nx: number, ny: number, f: Frame): ZoomView {
  const scale = clamp(v.scale * factor, ZOOM.min, ZOOM.max);
  const before = f.halfH / v.scale;
  const after = f.halfH / scale;
  const px = v.x + nx * before * f.aspect;
  const py = v.y + ny * before;
  return clampPan({ scale, x: px - nx * after * f.aspect, y: py - ny * after }, f);
}

/** Drag the view by a change in normalized device coordinates (content follows the fingers). */
export function panBy(v: ZoomView, dnx: number, dny: number, f: Frame): ZoomView {
  const half = f.halfH / v.scale;
  return clampPan({ scale: v.scale, x: v.x - dnx * half * f.aspect, y: v.y - dny * half }, f);
}

/** Ease `shown` toward `target` (scale in log space, so zooming feels even). */
export function easeZoom(shown: ZoomView, target: ZoomView, k: number): void {
  const a = Math.min(1, Math.max(0, k));
  shown.scale = Math.exp(
    Math.log(shown.scale) + (Math.log(target.scale) - Math.log(shown.scale)) * a,
  );
  shown.x += (target.x - shown.x) * a;
  shown.y += (target.y - shown.y) * a;
  if (Math.abs(shown.scale - target.scale) < 1e-4) shown.scale = target.scale;
}

/** Wheel delta (any deltaMode) → zoom factor. Pinch-zoom on trackpads arrives as ctrl+wheel. */
export function wheelFactor(deltaY: number, deltaMode: number, ctrl: boolean): number {
  const px = deltaMode === 1 ? deltaY * 32 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-px * (ctrl ? 0.01 : 0.0015));
}
