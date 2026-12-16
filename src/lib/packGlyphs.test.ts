import { describe, expect, it } from 'vitest';
import { buildBouquet } from './buildBouquet';
import { packGlyphs } from './packGlyphs';
import { GLYPH_ALPHABET, HEART, PHRASE_CELLS } from './phrases';
import { blobMask, makeGrid } from './testUtils';

const COLS = 80;
const ROWS = 50;
const mask = blobMask(COLS, ROWS);
const grid = makeGrid(COLS, ROWS, (c, r) =>
  mask.data[r * COLS + c] ? [200, 50, 90, 255] : [255, 255, 255, 255],
);
const { glyphs } = buildBouquet(grid, { depth: 55, tolerance: 55 });
const packed = packGlyphs(glyphs);

describe('packGlyphs', () => {
  it('drops spaces and keeps everything else in order', () => {
    const drawn = glyphs.filter((g) => g.char !== ' ');
    expect(packed.count).toBe(drawn.length);
    expect(packed.count).toBeLessThan(glyphs.length);
    drawn.forEach((g, i) => {
      expect(GLYPH_ALPHABET[packed.glyph[i]!]).toBe(g.char);
      expect(packed.lang[i]).toBe(g.lang);
      expect(packed.instanceId[i]).toBe(g.instanceId);
      expect(packed.position[i * 3]).toBeCloseTo(g.x, 4);
      expect(packed.position[i * 3 + 2]).toBeCloseTo(g.z, 4);
      expect([...packed.color.subarray(i * 3, i * 3 + 3)]).toEqual([...g.color]);
    });
  });

  it('uses a fixed alphabet: every phrase letter and ♥, each once, no space', () => {
    const expected = new Set([...PHRASE_CELLS.flat(), HEART]);
    expected.delete(' ');
    expect(GLYPH_ALPHABET.length).toBe(expected.size);
    expect(new Set(GLYPH_ALPHABET)).toEqual(expected);
    const used = new Set(packed.glyph);
    expect(used.size).toBe(GLYPH_ALPHABET.length);
  });

  it('reports the half extents', () => {
    expect(packed.extent.x).toBeGreaterThan(COLS * 0.4);
    expect(packed.extent.x).toBeLessThanOrEqual(COLS / 2);
    expect(packed.extent.z).toBeGreaterThan(0);
  });
});
