import { describe, expect, it } from 'vitest';
import { glyphsFromMask } from './buildBouquet';
import {
  decodeBouquet,
  encodeBouquet,
  fromBase64Url,
  medianCut,
  SETTING,
  ShareError,
  toBase64Url,
} from './shareCodec';
import { blobMask, makeGrid } from './testUtils';

const cols = 100;
const rows = 73;
const mask = blobMask(cols, rows);
// A smooth two-tone bouquet: rose on the left, gold on the right, shaded by row.
const grid = makeGrid(cols, rows, (c, r) => {
  const t = c / cols;
  const shade = 0.6 + 0.4 * (r / rows);
  return [
    Math.round((230 * (1 - t) + 250 * t) * shade),
    Math.round((70 * (1 - t) + 190 * t) * shade),
    Math.round((120 * (1 - t) + 60 * t) * shade),
    255,
  ];
});
const settings = new Map([
  [SETTING.depth, 55],
  [SETTING.motion, 1],
  [SETTING.hearts, 0],
  [SETTING.visible, 0b10111],
]);

describe('share codec', () => {
  it('round-trips the exact shape, settings and a caption in any script', async () => {
    const caption = 'Ես քեզ սիրում եմ — für immer ♥';
    const data = await encodeBouquet(grid, mask, settings, caption);
    const back = await decodeBouquet(data);
    expect(back.mask.cols).toBe(cols);
    expect(back.mask.rows).toBe(rows);
    expect(Array.from(back.mask.data)).toEqual(Array.from(mask.data));
    expect([...back.settings]).toEqual([...settings]);
    expect(back.caption).toBe(caption);
  });

  it('keeps colors close to the photo', async () => {
    const back = await decodeBouquet(await encodeBouquet(grid, mask, settings, ''));
    let worst = 0;
    for (let c = 0; c < cols * rows; c++) {
      if (!mask.data[c]) {
        expect(back.grid.data[c * 4 + 3]).toBe(0);
        continue;
      }
      expect(back.grid.data[c * 4 + 3]).toBe(255);
      for (let ch = 0; ch < 3; ch++) {
        worst = Math.max(
          worst,
          Math.abs((back.grid.data[c * 4 + ch] ?? 0) - (grid.data[c * 4 + ch] ?? 0)),
        );
      }
    }
    expect(worst).toBeLessThan(40);
  });

  it('rebuilds the same bouquet layout from the link', async () => {
    const back = await decodeBouquet(await encodeBouquet(grid, mask, settings, ''));
    const a = glyphsFromMask(grid, mask, 55);
    const b = glyphsFromMask(back.grid, back.mask, 55);
    expect(b.glyphs.map((g) => g.char).join('')).toBe(a.glyphs.map((g) => g.char).join(''));
    expect(b.counts).toEqual(a.counts);
  });

  it('stays short enough to share and to print as a QR code', async () => {
    const data = await encodeBouquet(grid, mask, settings, 'For you, my love');
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(data.length).toBeLessThan(1500);
  });

  it('refuses damaged or oversized links with a readable error', async () => {
    const data = await encodeBouquet(grid, mask, settings, '');
    await expect(decodeBouquet(data.slice(0, data.length >> 1))).rejects.toBeInstanceOf(ShareError);
    await expect(decodeBouquet('not-a-bouquet')).rejects.toBeInstanceOf(ShareError);

    // A well-formed header claiming a 4000 × 4000 grid.
    const huge = new Uint8Array([1, 0x0f, 0xa0, 0x0f, 0xa0, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
    const stream = new Blob([huge]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    await expect(decodeBouquet(toBase64Url(packed))).rejects.toThrow('Bad bouquet size.');
  });

  it('base64url round-trips every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(Array.from(fromBase64Url(toBase64Url(bytes)))).toEqual(Array.from(bytes));
  });

  it('median cut returns at most n colors, averaging each box', () => {
    const colors = [
      [0, 0, 0],
      [10, 0, 0],
      [250, 250, 250],
      [240, 250, 250],
    ] as const;
    const palette = medianCut(colors, 2);
    expect(palette).toHaveLength(2);
    expect(palette).toContainEqual([5, 0, 0]);
    expect(palette).toContainEqual([245, 250, 250]);
    expect(medianCut([], 8)).toEqual([[0, 0, 0]]);
  });
});

describe('compact QR links (base43)', () => {
  it('round-trips every byte value, even and odd lengths', async () => {
    const { toBase43, fromBase43, BASE43 } = await import('./shareCodec');
    for (const n of [0, 1, 2, 3, 255, 256, 257]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 13) & 0xff);
      const text = toBase43(bytes);
      expect([...text].every((c) => BASE43.includes(c))).toBe(true);
      expect(Array.from(fromBase43(text))).toEqual(Array.from(bytes));
    }
    expect(Array.from(fromBase43(toBase43(Uint8Array.from([255, 255, 0]))))).toEqual([255, 255, 0]);
  });

  it('rejects text that is not base43', async () => {
    const { fromBase43 } = await import('./shareCodec');
    expect(() => fromBase43('abc')).toThrow();
    expect(() => fromBase43('0000')).toThrow();
    expect(() => fromBase43(':::')).toThrow();
  });
});
