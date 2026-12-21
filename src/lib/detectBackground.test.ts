import { describe, expect, it } from 'vitest';
import {
  autoCut,
  autoTolerance,
  backgroundDistance,
  borderAverage,
  detectBackground,
} from './detectBackground';
import { makeGrid } from './testUtils';

const WHITE = [255, 255, 255, 255] as const;
const RED = [220, 30, 60, 255] as const;
const CLEAR = [0, 0, 0, 0] as const;

/** 6×5 white grid with a 2×2 red square in the middle. */
const grid = makeGrid(6, 5, (c, r) => (c >= 2 && c <= 3 && r >= 1 && r <= 2 ? RED : WHITE));
const at = (data: Uint8Array, cols: number, c: number, r: number) => data[r * cols + c];

describe('detectBackground', () => {
  it('averages the border color', () => {
    expect(borderAverage(grid)).toEqual([255, 255, 255]);
  });

  it('keeps cells far from the border color', () => {
    const { data } = detectBackground(grid, 55);
    expect(at(data, 6, 2, 1)).toBe(1);
    expect(at(data, 6, 3, 2)).toBe(1);
    expect(at(data, 6, 0, 0)).toBe(0);
    expect(at(data, 6, 4, 3)).toBe(0);
    expect(data.reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('tolerance 0 keeps every opaque cell', () => {
    const { data } = detectBackground(grid, 0);
    expect(data.every((v) => v === 1)).toBe(true);
  });

  it('skips transparent cells, both in the average and the mask', () => {
    // Transparent border with a black ring just inside: the average must ignore the clear cells.
    const g = makeGrid(5, 5, (c, r) =>
      c === 0 || r === 0 ? CLEAR : c === 2 && r === 2 ? RED : [0, 0, 0, 255],
    );
    expect(borderAverage(g)).toEqual([0, 0, 0]);
    const { data } = detectBackground(g, 55);
    expect(at(data, 5, 0, 0)).toBe(0);
    expect(at(data, 5, 2, 2)).toBe(1);
    expect(at(data, 5, 1, 1)).toBe(0);
  });

  it('keeps all opaque cells when the whole border is transparent', () => {
    const g = makeGrid(4, 4, (c, r) => (c === 0 || r === 0 || c === 3 || r === 3 ? CLEAR : WHITE));
    const { data } = detectBackground(g, 55);
    expect(Array.from(data)).toEqual([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0]);
  });
});

const kept = (data: Uint8Array) => data.reduce((a, b) => a + b, 0);
/** Square "flower" of the given color in the middle third of a cols×rows grid. */
const inMiddle = (c: number, r: number, cols: number, rows: number) =>
  c >= cols / 3 && c < (2 * cols) / 3 && r >= rows / 3 && r < (2 * rows) / 3;

describe('automatic background cut', () => {
  it('picks a cut between the background and the flower', () => {
    const dist = new Float32Array([...Array<number>(60).fill(3), ...Array<number>(40).fill(90)]);
    const t = autoTolerance(dist);
    expect(t).toBeGreaterThan(3);
    expect(t).toBeLessThanOrEqual(90);
  });

  it('removes a lighting gradient across the background', () => {
    // Grey wall darkening from left to right, as in a studio photo.
    const g = makeGrid(30, 30, (c, r) => {
      if (inMiddle(c, r, 30, 30)) return RED;
      const v = Math.round(200 - c * 3);
      return [v, v, v + 4, 255];
    });
    const { data } = detectBackground(g, autoCut(g));
    expect(kept(data)).toBe(100);
    expect(at(data, 30, 15, 15)).toBe(1);
  });

  it('removes a two-color background (wall above, table below)', () => {
    const g = makeGrid(30, 30, (c, r) => {
      if (inMiddle(c, r, 30, 30)) return [240, 200, 40, 255];
      return r < 20 ? [150, 170, 200, 255] : [120, 80, 50, 255];
    });
    const { data } = detectBackground(g, autoCut(g));
    expect(kept(data)).toBe(100);
  });

  it('keeps a pale flower that only roughly matches the wall, unless it touches the edge', () => {
    // White wall; a red ring around a cream center, and a cream patch at the edge.
    const CREAM = [250, 238, 215, 255] as const;
    const g = makeGrid(30, 30, (c, r) => {
      const dx = Math.abs(c - 15);
      const dy = Math.abs(r - 15);
      if (Math.max(dx, dy) <= 3) return CREAM;
      if (Math.max(dx, dy) <= 5) return RED;
      if (c >= 12 && c <= 17 && r <= 2) return CREAM;
      return WHITE;
    });
    const dist = backgroundDistance(g);
    const cream = dist?.[15 * 30 + 15] ?? 0;
    expect(cream).toBeGreaterThan(0);
    const { data } = detectBackground(g, cream * 1.5);
    expect(at(data, 30, 15, 15)).toBe(1); // enclosed cream stays
    expect(at(data, 30, 14, 1)).toBe(0); // cream at the edge goes
    expect(kept(data)).toBe(11 * 11);
  });

  it('drops stray specks and fills pinholes in the flower', () => {
    const g = makeGrid(80, 80, (c, r) => {
      if (c === 5 && r === 5) return RED; // one-cell speck
      if (inMiddle(c, r, 80, 80) && !(c === 40 && r === 40)) return RED; // pinhole at 40,40
      return WHITE;
    });
    const { data } = detectBackground(g, 40);
    expect(at(data, 80, 5, 5)).toBe(0);
    expect(at(data, 80, 40, 40)).toBe(1);
  });
});
