import { describe, expect, it } from 'vitest';
import { buildBouquet } from './buildBouquet';
import { packGlyphs } from './packGlyphs';
import { INTRO, planReveal } from './reveal';
import { blobMask, makeGrid } from './testUtils';

const COLS = 90;
const ROWS = 60;
const mask = blobMask(COLS, ROWS);
const grid = makeGrid(COLS, ROWS, (c, r) =>
  mask.data[r * COLS + c] ? [210, 60, 100, 255] : [255, 255, 255, 255],
);
const buffers = packGlyphs(buildBouquet(grid, { depth: 55, tolerance: 55 }).glyphs);
const plan = planReveal(buffers);

const glyphsOf = (id: number) =>
  Array.from({ length: buffers.count }, (_, i) => i).filter((i) => buffers.instanceId[i] === id);

describe('planReveal', () => {
  it('starts from one front-facing English "I love you", shown at time 0', () => {
    expect(plan.seedInstance).toBeGreaterThanOrEqual(0);
    const seed = glyphsOf(plan.seedInstance);
    expect(seed.length).toBe(8); // "I love you" without its two spaces
    for (const i of seed) {
      expect(buffers.lang[i]).toBe(0);
      expect(plan.times[i]).toBe(0);
      expect(buffers.normal[i * 2 + 1]).toBeGreaterThan(0);
    }
  });

  it('shows only the first phrase during the hold', () => {
    // Times are float32, so 1.4 is stored as 1.39999998: compare with a small margin.
    const early = Array.from(plan.times).filter((t) => t < INTRO.hold - 1e-4);
    expect(early.length).toBe(8);
  });

  it('reveals each phrase whole, all letters at once', () => {
    const ids = new Set(Array.from(buffers.instanceId).filter((id) => id >= 0));
    for (const id of ids) {
      const ts = new Set(glyphsOf(id).map((i) => plan.times[i]));
      expect(ts.size).toBe(1);
    }
  });

  it('reveals nearer phrases first and finishes within the intro', () => {
    const c = plan.seedCenter;
    const byId = new Map<number, { d: number; t: number }>();
    for (let i = 0; i < buffers.count; i++) {
      const id = buffers.instanceId[i]!;
      if (id < 0 || id === plan.seedInstance || byId.has(id)) continue;
      const g = glyphsOf(id);
      const mean = (k: number) =>
        g.reduce((s, j) => s + buffers.position[j * 3 + k]!, 0) / g.length;
      byId.set(id, {
        d: Math.hypot(mean(0) - c.x, mean(1) - c.y, mean(2) - c.z),
        t: plan.times[i]!,
      });
    }
    const sorted = [...byId.values()].sort((a, b) => a.d - b.d);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i]!.t).toBeGreaterThanOrEqual(sorted[i - 1]!.t - 1e-4);
    }
    const last = Math.max(...plan.times);
    expect(last).toBeLessThanOrEqual(INTRO.hold + INTRO.grow + INTRO.heartLag + 1e-4);
    expect(last + INTRO.fade).toBeLessThanOrEqual(INTRO.total);
  });

  it('frames the first phrase by its width', () => {
    expect(plan.seedWidth).toBeGreaterThan(8);
    expect(plan.seedWidth).toBeLessThan(14);
  });

  it('handles an empty bouquet', () => {
    const empty = packGlyphs([]);
    const p = planReveal(empty);
    expect(p.times.length).toBe(0);
    expect(p.seedInstance).toBe(-1);
  });
});
