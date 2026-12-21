import type { CellGrid, Mask } from './types';

/**
 * Background removal, per photo, without any model download.
 *
 * 1. Every opaque cell gets a distance from "background", measured in OKLab
 *    (equal distances look equally different) with color counted CHROMA×
 *    as much as lightness, since shadows mostly change lightness, and scaled
 *    to the 0–160 range of the Background cut slider. Background is described two ways, and a
 *    cell is as close as the nearer one:
 *    - a smooth gradient (a plane per color channel) fitted to the border
 *      cells, refitted twice without the worst-fitting ones, so petals or
 *      leaves touching the edge don't pull it;
 *    - up to three border colors (k-means). A color counts as background only
 *      if it holds a share of the corner cells or most of the border, so a
 *      wall-and-table photo works while a petal touching one side doesn't.
 * 2. autoTolerance picks the cut per photo with Otsu's method: the split of
 *    the distance histogram that best separates near from far.
 * 3. detectBackground cuts with hysteresis: cells clearly matching the
 *    background (distance < STRONG × the cut) go anywhere; cells that only
 *    roughly match (< the cut) go only where they connect to the photo's
 *    edge or to clear background. A white flower inside a white photo stays.
 * 4. Clean-up: flower specks under SPECK cells are dropped and background
 *    pockets under HOLE cells inside the flower are filled.
 */

export const MIN_ALPHA = 40;
/** Background cut slider range. */
export const CUT_MAX = 160;
/** OKLab distance × this = slider units. A clearly different color is ~60+. */
const SCALE = 300;
/** Share of border cells left out of each gradient refit. */
const TRIM = 0.35;
/** Border color groups. */
const CLUSTERS = 3;
/** Corner patch size, in cells. */
const CORNER = 3;
/** Weight of color (OKLab a, b) against lightness in distances. */
const CHROMA = 2.5;
/** Share of the cut under which a cell is background wherever it is. */
const STRONG = 0.35;

type Lab = [number, number, number];

// ------------------------------------------------------------------ color

function linear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** OKLab with color weighted CHROMA× against lightness: the space distances are measured in. */
function weighted(r: number, g: number, b: number): Lab {
  const [l, a, bb] = toOklab(r, g, b);
  return [l, a * CHROMA, bb * CHROMA];
}

/** sRGB 0–255 → OKLab. */
export function toOklab(r: number, g: number, b: number): Lab {
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const dist3 = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ------------------------------------------------------------------ model

interface BorderCell {
  readonly lab: Lab;
  readonly u: number;
  readonly v: number;
  readonly corner: boolean;
}

function borderCells(grid: CellGrid, labs: (Lab | null)[]): BorderCell[] {
  const { cols, rows } = grid;
  const out: BorderCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const onBorder = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
      const lab = labs[row * cols + col];
      if (!onBorder || !lab) continue;
      const nearX = col < CORNER || col >= cols - CORNER;
      const nearY = row < CORNER || row >= rows - CORNER;
      out.push({
        lab,
        u: cols > 1 ? col / (cols - 1) : 0,
        v: rows > 1 ? row / (rows - 1) : 0,
        corner: nearX && nearY,
      });
    }
  }
  return out;
}

/** Least squares c = a + b·u + d·v per channel. Returns 3 × [a, b, d]. */
function fitPlane(cells: readonly BorderCell[]): number[][] {
  // Normal equations for [1, u, v].
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const rhs = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const c of cells) {
    const x = [1, c.u, c.v];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++)
        (m[i] as number[])[j] = (m[i]?.[j] ?? 0) + (x[i] ?? 0) * (x[j] ?? 0);
      for (let ch = 0; ch < 3; ch++) {
        (rhs[ch] as number[])[i] = (rhs[ch]?.[i] ?? 0) + (x[i] ?? 0) * (c.lab[ch] ?? 0);
      }
    }
  }
  return rhs.map((b) => solve3(m, b));
}

/** Solve a 3×3 system (Cramer's rule); falls back to a flat plane if singular. */
function solve3(m: number[][], b: number[]): number[] {
  const at = (i: number, j: number) => m[i]?.[j] ?? 0;
  const det = (a: number[][]) =>
    (a[0]?.[0] ?? 0) * ((a[1]?.[1] ?? 0) * (a[2]?.[2] ?? 0) - (a[1]?.[2] ?? 0) * (a[2]?.[1] ?? 0)) -
    (a[0]?.[1] ?? 0) * ((a[1]?.[0] ?? 0) * (a[2]?.[2] ?? 0) - (a[1]?.[2] ?? 0) * (a[2]?.[0] ?? 0)) +
    (a[0]?.[2] ?? 0) * ((a[1]?.[0] ?? 0) * (a[2]?.[1] ?? 0) - (a[1]?.[1] ?? 0) * (a[2]?.[0] ?? 0));
  const full = [0, 1, 2].map((i) => [0, 1, 2].map((j) => at(i, j)));
  const d = det(full);
  const n = at(0, 0);
  if (Math.abs(d) < 1e-9) return [n > 0 ? (b[0] ?? 0) / n : 0, 0, 0];
  return [0, 1, 2].map(
    (k) => det(full.map((row, i) => row.map((v, j) => (j === k ? (b[i] ?? 0) : v)))) / d,
  );
}

const planeAt = (p: number[][], u: number, v: number): Lab => [
  (p[0]?.[0] ?? 0) + (p[0]?.[1] ?? 0) * u + (p[0]?.[2] ?? 0) * v,
  (p[1]?.[0] ?? 0) + (p[1]?.[1] ?? 0) * u + (p[1]?.[2] ?? 0) * v,
  (p[2]?.[0] ?? 0) + (p[2]?.[1] ?? 0) * u + (p[2]?.[2] ?? 0) * v,
];

/** Gradient fitted to the border, refitted twice without the worst TRIM share. */
function robustPlane(cells: readonly BorderCell[]): number[][] {
  let keep = cells;
  let plane = fitPlane(keep);
  for (let pass = 0; pass < 2 && cells.length >= 8; pass++) {
    const ranked = cells
      .map((c) => ({ c, r: dist3(c.lab, planeAt(plane, c.u, c.v)) }))
      .sort((a, b) => a.r - b.r);
    keep = ranked.slice(0, Math.max(3, Math.round(cells.length * (1 - TRIM)))).map((x) => x.c);
    plane = fitPlane(keep);
  }
  return plane;
}

/** k-means over border colors; returns the groups that count as background. */
function backgroundColors(cells: readonly BorderCell[]): Lab[] {
  if (cells.length === 0) return [];
  // Deterministic start: the median-lightness cell, then repeatedly the farthest cell.
  const byL = cells.slice().sort((a, b) => a.lab[0] - b.lab[0]);
  const mid = byL[byL.length >> 1];
  if (!mid) return [];
  const centers: Lab[] = [[...mid.lab]];
  while (centers.length < Math.min(CLUSTERS, cells.length)) {
    let far = cells[0];
    let farD = -1;
    for (const c of cells) {
      const d = Math.min(...centers.map((k) => dist3(c.lab, k)));
      if (d > farD) {
        farD = d;
        far = c;
      }
    }
    if (!far) break;
    centers.push([...far.lab]);
  }
  const owner = new Int32Array(cells.length);
  for (let iter = 0; iter < 8; iter++) {
    cells.forEach((c, i) => {
      let best = 0;
      centers.forEach((k, j) => {
        if (dist3(c.lab, k) < dist3(c.lab, centers[best] ?? k)) best = j;
      });
      owner[i] = best;
    });
    centers.forEach((k, j) => {
      const sum = [0, 0, 0];
      let n = 0;
      cells.forEach((c, i) => {
        if (owner[i] !== j) return;
        for (let ch = 0; ch < 3; ch++) sum[ch] = (sum[ch] ?? 0) + (c.lab[ch] ?? 0);
        n++;
      });
      if (n > 0) for (let ch = 0; ch < 3; ch++) k[ch] = (sum[ch] ?? 0) / n;
    });
  }
  const corners = cells.filter((c) => c.corner).length;
  return centers.filter((_, j) => {
    let share = 0;
    let cornerShare = 0;
    cells.forEach((c, i) => {
      if (owner[i] !== j) return;
      share++;
      if (c.corner) cornerShare++;
    });
    return share / cells.length >= 0.5 || (corners > 0 && cornerShare / corners >= 0.25);
  });
}

/** Each cell's color in the distance space, or null for transparent cells. */
function cellColors(grid: CellGrid): (Lab | null)[] {
  const { cols, rows, data } = grid;
  const labs: (Lab | null)[] = [];
  for (let c = 0; c < cols * rows; c++) {
    const i = c * 4;
    const opaque = (data[i + 3] ?? 0) >= MIN_ALPHA;
    labs.push(opaque ? weighted(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) : null);
  }
  return labs;
}

/** The fitted background, for tests and tuning: gradient at the four corners and the chosen colors. */
export function backgroundModel(grid: CellGrid): { corners: Lab[]; colors: Lab[] } | null {
  const labs = cellColors(grid);
  const border = borderCells(grid, labs);
  if (border.length === 0) return null;
  const plane = robustPlane(border);
  return {
    corners: [
      planeAt(plane, 0, 0),
      planeAt(plane, 1, 0),
      planeAt(plane, 0, 1),
      planeAt(plane, 1, 1),
    ],
    colors: backgroundColors(border),
  };
}

/**
 * Per cell: distance from background in slider units (0 = exactly
 * background), or −1 for transparent cells. null when nothing on the border
 * is opaque (no background to compare with).
 */
export function backgroundDistance(grid: CellGrid): Float32Array | null {
  const { cols, rows } = grid;
  const labs = cellColors(grid);
  const border = borderCells(grid, labs);
  if (border.length === 0) return null;
  const plane = robustPlane(border);
  const colors = backgroundColors(border);

  const out = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const c = row * cols + col;
      const lab = labs[c];
      if (!lab) {
        out[c] = -1;
        continue;
      }
      const u = cols > 1 ? col / (cols - 1) : 0;
      const v = rows > 1 ? row / (rows - 1) : 0;
      let d = dist3(lab, planeAt(plane, u, v));
      for (const k of colors) d = Math.min(d, dist3(lab, k));
      out[c] = d * SCALE;
    }
  }
  return out;
}

// ------------------------------------------------------------------ cut

/** Otsu's threshold over the opaque cells' distances, clamped to the slider range. */
export function autoTolerance(dist: Float32Array | null): number {
  if (!dist) return 0;
  const bins = new Float64Array(CUT_MAX + 1);
  let n = 0;
  for (const d of dist) {
    if (d < 0) continue;
    const bin = Math.min(CUT_MAX, Math.round(d));
    bins[bin] = (bins[bin] ?? 0) + 1;
    n++;
  }
  if (n === 0) return 0;
  let total = 0;
  bins.forEach((count, t) => (total += t * count));
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let bestT = 0;
  for (let t = 0; t <= CUT_MAX; t++) {
    wB += bins[t] ?? 0;
    if (wB === 0) continue;
    const wF = n - wB;
    if (wF === 0) break;
    sumB += t * (bins[t] ?? 0);
    const mB = sumB / wB;
    const mF = (total - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      bestT = t;
    }
  }
  // Otsu returns the last background bin; cut just above it.
  return Math.min(CUT_MAX, bestT + 1);
}

/** The automatic Background cut for this grid. */
export function autoCut(grid: CellGrid): number {
  return autoTolerance(backgroundDistance(grid));
}

/**
 * 1 = flower, 0 = background. tolerance is the Background cut (0 keeps every
 * opaque cell); see the file comment for how cells are judged.
 */
export function detectBackground(grid: CellGrid, tolerance: number): Mask {
  const { cols, rows } = grid;
  const total = cols * rows;
  const mask = new Uint8Array(total);
  const dist = backgroundDistance(grid);
  if (!dist || tolerance <= 0) {
    for (let c = 0; c < total; c++)
      if (dist === null ? isOpaque(grid, c) : (dist[c] ?? -1) >= 0) mask[c] = 1;
    return { cols, rows, data: mask };
  }

  // Hysteresis flood: clear background anywhere seeds it; rough matches spread from it and the edge.
  const BG = 0;
  const FLOWER = 1;
  const UNSET = 2;
  const state = new Uint8Array(total).fill(UNSET);
  const queue: number[] = [];
  const strong = tolerance * STRONG;
  for (let c = 0; c < total; c++) {
    const d = dist[c] ?? -1;
    const row = Math.floor(c / cols);
    const col = c % cols;
    const onBorder = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
    if (d < 0 || d < strong || (onBorder && d < tolerance)) {
      state[c] = BG;
      queue.push(c);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q] ?? 0;
    const row = Math.floor(c / cols);
    const col = c % cols;
    for (const [dr, dc] of NEIGHBORS) {
      const r2 = row + dr;
      const c2 = col + dc;
      if (r2 < 0 || r2 >= rows || c2 < 0 || c2 >= cols) continue;
      const n2 = r2 * cols + c2;
      if (state[n2] !== UNSET || (dist[n2] ?? 0) >= tolerance) continue;
      state[n2] = BG;
      queue.push(n2);
    }
  }
  for (let c = 0; c < total; c++) mask[c] = state[c] === BG ? 0 : FLOWER;

  cleanUp(mask, cols, rows, dist);
  return { cols, rows, data: mask };
}

const NEIGHBORS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

function isOpaque(grid: CellGrid, c: number): boolean {
  return (grid.data[c * 4 + 3] ?? 0) >= MIN_ALPHA;
}

/** Drop flower specks and fill background pockets, both relative to the grid size. */
function cleanUp(mask: Uint8Array, cols: number, rows: number, dist: Float32Array): void {
  const total = cols * rows;
  // Scaled to the grid: at full detail (~160×120) a speck is under 15 cells, a pocket under 29.
  const speck = Math.round(total * 0.0008);
  const hole = Math.round(total * 0.0015);
  const seen = new Uint8Array(total);
  const stack: number[] = [];
  const cells: number[] = [];
  for (let start = 0; start < total; start++) {
    if (seen[start]) continue;
    const value = mask[start] ?? 0;
    cells.length = 0;
    let touchesEdge = false;
    let transparent = false;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const c = stack.pop() ?? 0;
      cells.push(c);
      const row = Math.floor(c / cols);
      const col = c % cols;
      if (row === 0 || row === rows - 1 || col === 0 || col === cols - 1) touchesEdge = true;
      if ((dist[c] ?? 0) < 0) transparent = true;
      for (const [dr, dc] of NEIGHBORS) {
        const r2 = row + dr;
        const c2 = col + dc;
        if (r2 < 0 || r2 >= rows || c2 < 0 || c2 >= cols) continue;
        const n2 = r2 * cols + c2;
        if (seen[n2] || mask[n2] !== value) continue;
        seen[n2] = 1;
        stack.push(n2);
      }
    }
    if (value === 1 && cells.length < speck) for (const c of cells) mask[c] = 0;
    else if (value === 0 && !touchesEdge && !transparent && cells.length < hole) {
      for (const c of cells) mask[c] = 1;
    }
  }
}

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
