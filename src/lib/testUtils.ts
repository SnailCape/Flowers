import type { CellGrid, Mask } from './types';

type RGBA = readonly [number, number, number, number];

/** Build a grid by calling `fill(col, row)` for every cell. */
export function makeGrid(
  cols: number,
  rows: number,
  fill: (col: number, row: number) => RGBA,
): CellGrid {
  const data = new Uint8ClampedArray(cols * rows * 4);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      data.set(fill(col, row), (row * cols + col) * 4);
    }
  }
  return { cols, rows, data };
}

/** Mask from strings: '#' = flower, anything else = background. */
export function maskFrom(lines: readonly string[]): Mask {
  const rows = lines.length;
  const cols = Math.max(...lines.map((l) => l.length));
  const data = new Uint8Array(cols * rows);
  lines.forEach((line, row) => {
    Array.from(line).forEach((ch, col) => {
      if (ch === '#') data[row * cols + col] = 1;
    });
  });
  return { cols, rows, data };
}

/** A filled ellipse mask, roughly bouquet-sized. */
export function blobMask(cols: number, rows: number): Mask {
  const data = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const dx = (col + 0.5 - cols / 2) / (cols * 0.45);
      const dy = (row + 0.5 - rows / 2) / (rows * 0.45);
      if (dx * dx + dy * dy <= 1) data[row * cols + col] = 1;
    }
  }
  return { cols, rows, data };
}
