import type { CellGrid, Mask } from './types';

export const MIN_ALPHA = 40;

/** Average RGB of the opaque border cells, or null if the border is all transparent. */
export function borderAverage(grid: CellGrid): readonly [number, number, number] | null {
  const { cols, rows, data } = grid;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const onBorder = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
      if (!onBorder) continue;
      const i = (row * cols + col) * 4;
      if ((data[i + 3] ?? 0) < MIN_ALPHA) continue;
      r += data[i] ?? 0;
      g += data[i + 1] ?? 0;
      b += data[i + 2] ?? 0;
      n++;
    }
  }
  return n === 0 ? null : [r / n, g / n, b / n];
}

/**
 * A cell is flower when it is opaque (alpha ≥ 40) and its RGB distance from the
 * average border color is at least `tolerance`. tolerance 0 keeps every opaque cell.
 */
export function detectBackground(grid: CellGrid, tolerance: number): Mask {
  const { cols, rows, data } = grid;
  const bg = borderAverage(grid);
  const mask = new Uint8Array(cols * rows);
  for (let c = 0; c < cols * rows; c++) {
    const i = c * 4;
    if ((data[i + 3] ?? 0) < MIN_ALPHA) continue;
    if (bg === null || tolerance <= 0) {
      mask[c] = 1;
      continue;
    }
    const dr = (data[i] ?? 0) - bg[0];
    const dg = (data[i + 1] ?? 0) - bg[1];
    const db = (data[i + 2] ?? 0) - bg[2];
    if (Math.sqrt(dr * dr + dg * dg + db * db) >= tolerance) mask[c] = 1;
  }
  return { cols, rows, data: mask };
}
