import { describe, expect, it } from 'vitest';
import { buildRings, depthFromSlider, findRuns, MIN_DEPTH, ringSlots } from './buildRings';
import { maskFrom } from './testUtils';

describe('findRuns', () => {
  it('finds every run of flower cells as [start, end)', () => {
    expect(findRuns([0, 1, 1, 0, 1, 0, 0, 1, 1, 1])).toEqual([
      [1, 3],
      [4, 5],
      [7, 10],
    ]);
  });

  it('handles empty, full and edge rows', () => {
    expect(findRuns([])).toEqual([]);
    expect(findRuns([0, 0, 0])).toEqual([]);
    expect(findRuns([1, 1, 1])).toEqual([[0, 3]]);
    expect(findRuns([1, 0, 1])).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
});

describe('depthFromSlider', () => {
  it('maps 0–100 to 0–1.2 with a floor of 0.08', () => {
    expect(depthFromSlider(100)).toBeCloseTo(1.2);
    expect(depthFromSlider(55)).toBeCloseTo(0.66);
    expect(depthFromSlider(0)).toBe(MIN_DEPTH);
  });
});

describe('ringSlots', () => {
  it('slot count grows with the run width', () => {
    const counts = [2, 6, 12, 24, 48, 96].map((w) => ringSlots(0, w, 0.66).length);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]!);
  });

  it('places one slot per unit of arc length', () => {
    const slots = ringSlots(10, 50, 0.66);
    // Ramanujan's approximation of the ellipse perimeter.
    const a = 20;
    const b = 20 * 0.66;
    const p = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    expect(Math.abs(slots.length - p)).toBeLessThanOrEqual(1);
    for (let i = 1; i < slots.length; i++) {
      const d = Math.hypot(slots[i]!.x - slots[i - 1]!.x, slots[i]!.z - slots[i - 1]!.z);
      expect(d).toBeGreaterThan(0.95);
      expect(d).toBeLessThanOrEqual(1.0001);
    }
  });

  it('is a closed loop: starts at the left edge, covers front and back, ends near the start', () => {
    const slots = ringSlots(10, 30, 0.66);
    const first = slots[0]!;
    const last = slots[slots.length - 1]!;
    expect(first.x).toBeCloseTo(10);
    expect(first.z).toBeCloseTo(0);
    expect(slots.some((s) => s.z > 5)).toBe(true);
    expect(slots.some((s) => s.z < -5)).toBe(true);
    // The gap that closes the loop is no bigger than the normal spacing.
    expect(Math.hypot(last.x - first.x, last.z - first.z)).toBeLessThanOrEqual(1.5);
  });

  it('runs across the front first, then back right-to-left (reads left-to-right from behind)', () => {
    const slots = ringSlots(0, 40, 0.66);
    const front = slots.filter((s) => s.z > 0.5);
    const back = slots.filter((s) => s.z < -0.5);
    const frontStart = slots.indexOf(front[0]!);
    const backStart = slots.indexOf(back[0]!);
    expect(frontStart).toBeLessThan(backStart);
    for (let i = 1; i < front.length; i++) expect(front[i]!.x).toBeGreaterThan(front[i - 1]!.x);
    for (let i = 1; i < back.length; i++) expect(back[i]!.x).toBeLessThan(back[i - 1]!.x);
  });

  it('stores unit normals that point outward', () => {
    const slots = ringSlots(0, 20, 0.66);
    for (const s of slots) {
      expect(Math.hypot(s.nx, s.nz)).toBeCloseTo(1);
      // Outward: the normal points away from the center (10, 0).
      expect((s.x - 10) * s.nx + s.z * s.nz).toBeGreaterThan(0);
    }
  });

  it('keeps a minimum size for 1-cell runs and a minimum depth radius', () => {
    const tiny = ringSlots(5, 6, MIN_DEPTH);
    // w = dz = 0.5 → a circle of perimeter π → 3 slots
    expect(tiny.length).toBe(3);
    const flat = ringSlots(0, 40, MIN_DEPTH);
    // dz = max(0.5, 20·0.08 = 1.6)
    expect(Math.max(...flat.map((s) => s.z))).toBeCloseTo(1.6, 1);
  });
});

describe('buildRings', () => {
  it('makes one ring per run, in row order', () => {
    const rings = buildRings(maskFrom(['..##..###', '#########', '.........']), 0.66);
    expect(rings.map((r) => [r.row, r.start, r.end])).toEqual([
      [0, 2, 4],
      [0, 6, 9],
      [1, 0, 9],
    ]);
    for (const r of rings) expect(r.slots.length).toBeGreaterThan(0);
  });
});
