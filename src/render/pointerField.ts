/**
 * Where the cursor or finger is, for the letters to react to it.
 *
 * - Mouse: letters near the cursor lift and glow while it is over the stage.
 * - Touch: holding a finger still does the same; once it moves it is a drag
 *   (turning the bouquet) and the glow lets go.
 * - A tap or click (no real movement, short) sends a ring wave outward.
 *
 * Positions are normalized device coordinates (−1 … 1, y up), times are
 * seconds on the performance.now() clock.
 */

/** Ripples that can be in flight at once; the oldest is replaced. */
export const RIPPLE_SLOTS = 4;
/** Movement (CSS px) after which a press is a drag, not a tap. */
export const TAP_SLOP = 8;
/** Presses longer than this (s) are holds, not taps. */
export const TAP_MAX = 0.45;
/** Start time of an empty ripple slot: long finished. */
export const NO_RIPPLE = -1e3;

export interface PointerField {
  x: number;
  y: number;
  /** True while letters should react to (x, y). */
  hover: boolean;
  /** RIPPLE_SLOTS × (x, y, start time). */
  readonly ripples: Float32Array;
  next: number;
  down: { cx: number; cy: number; t: number; touch: boolean; moved: boolean } | null;
}

export interface PointerSample {
  /** Normalized device coordinates. */
  readonly x: number;
  readonly y: number;
  /** Client coordinates (CSS px), for the tap slop. */
  readonly cx: number;
  readonly cy: number;
  readonly touch: boolean;
}

export function createPointerField(): PointerField {
  const ripples = new Float32Array(RIPPLE_SLOTS * 3);
  for (let i = 0; i < RIPPLE_SLOTS; i++) ripples[i * 3 + 2] = NO_RIPPLE;
  return { x: 0, y: 0, hover: false, ripples, next: 0, down: null };
}

export function pointerDown(f: PointerField, p: PointerSample, now: number): void {
  f.down = { cx: p.cx, cy: p.cy, t: now, touch: p.touch, moved: false };
  f.x = p.x;
  f.y = p.y;
  f.hover = true;
}

export function pointerMove(f: PointerField, p: PointerSample): void {
  const d = f.down;
  if (d && !d.moved && Math.hypot(p.cx - d.cx, p.cy - d.cy) > TAP_SLOP) {
    d.moved = true;
    // A finger that moves is turning the bouquet, not pointing at letters.
    if (d.touch) f.hover = false;
  }
  if (p.touch && (!d || d.moved)) return;
  f.x = p.x;
  f.y = p.y;
  f.hover = true;
}

/** Returns true when the press was a tap (and started a ripple). */
export function pointerUp(f: PointerField, p: PointerSample, now: number): boolean {
  const d = f.down;
  f.down = null;
  if (p.touch) f.hover = false;
  if (!d || d.moved || now - d.t > TAP_MAX) return false;
  addRipple(f, d.touch ? p.x : f.x, d.touch ? p.y : f.y, now);
  return true;
}

/** A second finger joined (a pinch): the press is no longer a tap, and nothing is pointed at. */
export function pointerCancel(f: PointerField): void {
  if (f.down) f.down.moved = true;
  f.hover = false;
}

export function pointerLeave(f: PointerField): void {
  if (!f.down) f.hover = false;
}

export function addRipple(f: PointerField, x: number, y: number, now: number): void {
  const i = f.next * 3;
  f.ripples[i] = x;
  f.ripples[i + 1] = y;
  f.ripples[i + 2] = now;
  f.next = (f.next + 1) % RIPPLE_SLOTS;
}
