import type { Mask, Ring, Slot } from './types';

export const MIN_DEPTH = 0.08;
export const ELLIPSE_STEPS = 400;
export const SLOT_SPACING = 1.0;

/** 3D depth slider (0–100) → depth factor, at least MIN_DEPTH. */
export function depthFromSlider(slider: number): number {
  return Math.max(MIN_DEPTH, (slider / 100) * 1.2);
}

/** Every run of consecutive 1s in `row` as [start, end). */
export function findRuns(row: ArrayLike<number>): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= row.length; i++) {
    const on = i < row.length && row[i] === 1;
    if (on && start < 0) start = i;
    else if (!on && start >= 0) {
      runs.push([start, i]);
      start = -1;
    }
  }
  return runs;
}

/**
 * Slots around the ellipse x = m + w·cos t, z = dz·sin t, walking t from π down
 * to −π: left edge → front (z > 0) → right edge → back (z < 0). One slot every
 * SLOT_SPACING of arc length, so on the back x decreases, which reads
 * left-to-right when seen from behind.
 */
export function ringSlots(start: number, end: number, depth: number): Slot[] {
  const m = (start + end) / 2;
  const w = Math.max(0.5, (end - start) / 2);
  const dz = Math.max(0.5, w * depth);
  const at = (t: number) => ({ x: m + w * Math.cos(t), z: dz * Math.sin(t), t });

  const step = (i: number) => at(Math.PI - (2 * Math.PI * i) / ELLIPSE_STEPS);

  // Pass 1: perimeter of the fine polyline.
  let perimeter = 0;
  for (let i = 1, a = step(0); i <= ELLIPSE_STEPS; i++) {
    const b = step(i);
    perimeter += Math.hypot(b.x - a.x, b.z - a.z);
    a = b;
  }
  // Stop half a spacing before closing the loop so the last slot doesn't sit on the first.
  const lastSlotAt = perimeter - SLOT_SPACING / 2;

  // Pass 2: walk the same polyline and drop a slot every SLOT_SPACING.
  const slots: Slot[] = [];
  let next = 0;
  for (let i = 1, a = step(0), walked = 0; i <= ELLIPSE_STEPS && next <= lastSlotAt; i++) {
    const b = step(i);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    while (next <= walked + len && next <= lastSlotAt) {
      const f = len > 0 ? (next - walked) / len : 0;
      slots.push(slotAt(a, b, f));
      next += SLOT_SPACING;
    }
    walked += len;
    a = b;
  }
  return slots;

  function slotAt(a: ReturnType<typeof at>, b: ReturnType<typeof at>, f: number): Slot {
    const t = a.t + (b.t - a.t) * f;
    const nxRaw = Math.cos(t) / w;
    const nzRaw = Math.sin(t) / dz;
    const n = Math.hypot(nxRaw, nzRaw);
    return {
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      nx: nxRaw / n,
      nz: nzRaw / n,
    };
  }
}

/** One closed ring per run of flower cells, in row order then left to right. */
export function buildRings(mask: Mask, depth: number): Ring[] {
  const rings: Ring[] = [];
  for (let row = 0; row < mask.rows; row++) {
    const line = mask.data.subarray(row * mask.cols, (row + 1) * mask.cols);
    for (const [start, end] of findRuns(line)) {
      rings.push({ row, start, end, slots: ringSlots(start, end, depth) });
    }
  }
  return rings;
}
