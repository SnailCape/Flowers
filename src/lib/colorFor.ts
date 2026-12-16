import type { RGB } from './types';

const MIN_MAX_CHANNEL = 150;
const LIFT = 18;

/** Relative luminance (Rec. 709 weights) of an sRGB color, 0 … 1. */
export function luminance([r, g, b]: RGB): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Lift a photo color so it reads on the dark stage: if its brightest channel is
 * under 150, scale it up until it is 150; then add 18 to every channel (max 255).
 */
export function colorFor(r: number, g: number, b: number): { color: RGB; lum: number } {
  const max = Math.max(r, g, b);
  const k = max > 0 && max < MIN_MAX_CHANNEL ? MIN_MAX_CHANNEL / max : 1;
  const lift = (v: number) => Math.min(255, Math.round(v * k) + LIFT);
  const color: RGB = [lift(r), lift(g), lift(b)];
  return { color, lum: luminance(color) };
}
