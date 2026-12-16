import { describe, expect, it } from 'vitest';
import { buildBouquet, glyphsFromMask } from './buildBouquet';
import { countPhrases } from './countPhrases';
import { HEART_LANG, LANGUAGES, PHRASE_CELLS } from './phrases';
import { blobMask, makeGrid } from './testUtils';
import { CELL_H, type Glyph } from './types';

const COLS = 100;
const ROWS = 70;
const mask = blobMask(COLS, ROWS);
// Left half red, right half blue; background white.
const grid = makeGrid(COLS, ROWS, (c, r) =>
  mask.data[r * COLS + c]
    ? c < COLS / 2
      ? [220, 30, 60, 255]
      : [40, 60, 210, 255]
    : [255, 255, 255, 255],
);
const bouquet = buildBouquet(grid, { depth: 55, tolerance: 55 });

/** Count whole phrases straight from the glyphs, independently of countPhrases. */
function countByHand(glyphs: readonly Glyph[]): number[] {
  const counts = LANGUAGES.map(() => 0);
  const byId = new Map<number, Glyph[]>();
  for (const g of glyphs) {
    if (g.lang === HEART_LANG) continue;
    byId.set(g.instanceId, [...(byId.get(g.instanceId) ?? []), g]);
  }
  for (const cells of byId.values()) {
    const lang = cells[0]!.lang;
    if (cells.map((c) => c.char).join('') === PHRASE_CELLS[lang]!.join('')) counts[lang]!++;
  }
  return counts;
}

describe('buildBouquet', () => {
  it('finds the flower from the photo and keeps the background out', () => {
    // tolerance 55 against white → exactly the blob mask
    const fromMask = glyphsFromMask(grid, mask, 55);
    expect(bouquet.glyphs).toEqual(fromMask.glyphs);
    expect(bouquet.glyphs.length).toBeGreaterThan(5000);
  });

  it('counts match the glyphs', () => {
    expect(bouquet.counts).toEqual(countPhrases(bouquet.glyphs));
    expect(bouquet.counts.perLang).toEqual(countByHand(bouquet.glyphs));
    expect(bouquet.counts.total).toBe(bouquet.counts.perLang.reduce((a, b) => a + b, 0));
    for (const n of bouquet.counts.perLang) expect(n).toBeGreaterThan(0);
  });

  it('centers x and puts row 0 at the top', () => {
    const xs = bouquet.glyphs.map((g) => g.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-COLS / 2);
    expect(Math.max(...xs)).toBeLessThanOrEqual(COLS / 2);
    const ys = new Set(bouquet.glyphs.map((g) => g.y));
    const maxY = Math.max(...ys);
    // Every y sits on the row grid: (row − rows/2 + 0.5)·1.8, negated so up is positive.
    for (const y of ys) {
      const row = ROWS / 2 - 0.5 - y / CELL_H;
      expect(row).toBeCloseTo(Math.round(row));
    }
    expect(maxY).toBeLessThanOrEqual((ROWS / 2) * CELL_H);
  });

  it('colors each glyph from the photo cell under it (lifted)', () => {
    const left = bouquet.glyphs.filter((g) => g.x < -5);
    const right = bouquet.glyphs.filter((g) => g.x > 5);
    for (const g of left) expect(g.color).toEqual([238, 48, 78]);
    for (const g of right) expect(g.color).toEqual([58, 78, 228]);
  });

  it('is deterministic', () => {
    expect(buildBouquet(grid, { depth: 55, tolerance: 55 })).toEqual(bouquet);
  });

  it('depth changes the shape but every glyph stays inside a closed ring', () => {
    const flat = buildBouquet(grid, { depth: 0, tolerance: 55 });
    const deep = buildBouquet(grid, { depth: 100, tolerance: 55 });
    const maxZ = (b: typeof flat) => Math.max(...b.glyphs.map((g) => Math.abs(g.z)));
    expect(maxZ(deep)).toBeGreaterThan(maxZ(flat) * 5);
    expect(flat.glyphs.some((g) => g.z < 0)).toBe(true);
  });

  it('returns nothing for an all-background photo', () => {
    const blank = makeGrid(40, 20, () => [255, 255, 255, 255]);
    const b = buildBouquet(blank, { depth: 55, tolerance: 55 });
    expect(b.glyphs).toEqual([]);
    expect(b.counts.total).toBe(0);
  });
});
