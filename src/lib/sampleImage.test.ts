import { describe, expect, it } from 'vitest';
import { gridSize, sampleImage, type SamplingContext } from './sampleImage';

describe('gridSize', () => {
  it('uses CELL_H = 1.8 for the row count', () => {
    // 100 cols, square image → 100 / 1.8 = 55.6 → 56 rows
    expect(gridSize(800, 800, 100)).toEqual({ cols: 100, rows: 56 });
    // 440×580 sample canvas at 100 cols → 100·1.318/1.8 = 73.2 → 73
    expect(gridSize(440, 580, 100)).toEqual({ cols: 100, rows: 73 });
  });

  it('never goes below 10 rows', () => {
    expect(gridSize(2000, 100, 50).rows).toBe(10);
  });
});

describe('sampleImage', () => {
  it('draws the image at grid size and returns one RGBA per cell', () => {
    const calls: number[][] = [];
    const ctx: SamplingContext = {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      clearRect: () => {},
      drawImage: (_img, dx, dy, dw, dh) => calls.push([dx, dy, dw, dh]),
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(7) }),
    };
    const image = { width: 200, height: 360 } as unknown as CanvasImageSource & {
      width: number;
      height: number;
    };
    const grid = sampleImage(image, 50, () => ctx);
    expect(grid.cols).toBe(50);
    expect(grid.rows).toBe(50); // 50·1.8/1.8
    expect(calls).toEqual([[0, 0, 50, 50]]);
    expect(grid.data.length).toBe(50 * 50 * 4);
    expect(ctx.imageSmoothingEnabled).toBe(true);
  });
});
