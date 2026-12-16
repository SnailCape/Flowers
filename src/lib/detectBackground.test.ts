import { describe, expect, it } from 'vitest';
import { borderAverage, detectBackground } from './detectBackground';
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
