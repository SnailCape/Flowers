import { describe, expect, it } from 'vitest';
import { buildRings } from './buildRings';
import { layoutPhrases } from './layoutPhrases';
import { HEART, HEART_LANG, LANGUAGES, PHRASE_CELLS } from './phrases';
import { blobMask } from './testUtils';
import type { PlacedCell, Ring } from './types';

const rings = buildRings(blobMask(100, 70), 0.66);
const placed = layoutPhrases(rings);

function byInstance(cells: readonly PlacedCell[]): Map<number, PlacedCell[]> {
  const map = new Map<number, PlacedCell[]>();
  for (const c of cells) {
    if (c.instanceId < 0) continue;
    const list = map.get(c.instanceId) ?? [];
    list.push(c);
    map.set(c.instanceId, list);
  }
  return map;
}

/** A ring with n slots (positions don't matter for layout). */
const fakeRing = (n: number): Ring => ({
  row: 0,
  start: 0,
  end: 1,
  slots: Array.from({ length: n }, () => ({ x: 0, z: 0, nx: 0, nz: 1 })),
});

describe('layoutPhrases', () => {
  it('fills every slot of every ring exactly once', () => {
    const total = rings.reduce((n, r) => n + r.slots.length, 0);
    expect(placed.length).toBe(total);
    const keys = new Set(placed.map((p) => `${p.ring}:${p.slot}`));
    expect(keys.size).toBe(total);
  });

  it('places only whole phrases, in order, on consecutive slots of one ring', () => {
    const instances = byInstance(placed);
    expect(instances.size).toBeGreaterThan(100);
    for (const cells of instances.values()) {
      const lang = cells[0]!.lang;
      expect(lang).not.toBe(HEART_LANG);
      expect(cells.map((c) => c.char)).toEqual(PHRASE_CELLS[lang]);
      expect(new Set(cells.map((c) => c.ring)).size).toBe(1);
      cells.forEach((c, i) => {
        expect(c.lang).toBe(lang);
        expect(c.slot).toBe(cells[0]!.slot + i);
      });
    }
  });

  it('uses ♥ only as separators and fill, never inside a phrase', () => {
    for (const p of placed) {
      if (p.lang === HEART_LANG) {
        expect(p.char).toBe(HEART);
        expect(p.instanceId).toBe(-1);
      } else {
        expect(p.char).not.toBe(HEART);
      }
    }
  });

  it('fills a ring too short for any phrase with ♥', () => {
    const out = layoutPhrases([fakeRing(5)]);
    expect(out.map((p) => p.char).join('')).toBe('♥♥♥♥♥');
  });

  it('puts one ♥ after a phrase only when there is room', () => {
    // 6 slots: only "Te amo" (6) fits, no room for a separator.
    expect(
      layoutPhrases([fakeRing(6)])
        .map((p) => p.char)
        .join(''),
    ).toBe('Te amo');
    // 7 slots: "Te amo" + ♥
    expect(
      layoutPhrases([fakeRing(7)])
        .map((p) => p.char)
        .join(''),
    ).toBe('Te amo♥');
  });

  it('counts Armenian per character (16 cells)', () => {
    const armenian = [...byInstance(placed).values()].filter((c) => c[0]!.lang === 4);
    expect(armenian.length).toBeGreaterThan(0);
    for (const cells of armenian) {
      expect(cells.length).toBe(16);
      expect(cells.map((c) => c.char).join('')).toBe(LANGUAGES[4].phrase);
    }
  });

  it('keeps languages balanced', () => {
    // Long rings only, so every language always fits and the "least used" rule decides.
    const out = layoutPhrases(Array.from({ length: 40 }, () => fakeRing(200)));
    const counts = [0, 0, 0, 0, 0];
    for (const cells of byInstance(out).values()) counts[cells[0]!.lang]!++;
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(6);
  });

  it('is deterministic for a seed and changes with it', () => {
    const again = layoutPhrases(rings);
    expect(again).toEqual(placed);
    const other = layoutPhrases(rings, 1);
    expect(other.map((p) => p.char).join('')).not.toBe(placed.map((p) => p.char).join(''));
  });
});
