import { GLYPH_ALPHABET } from './phrases';
import type { Glyph, Lang } from './types';

const ALPHABET_INDEX = new Map(GLYPH_ALPHABET.map((c, i) => [c, i]));

/**
 * Glyphs as flat typed arrays, ready for GPU attributes and cheap to transfer
 * from a worker. Spaces are dropped: they take a cell in the layout but draw nothing.
 */
export interface GlyphBuffers {
  readonly count: number;
  /** x, y, z per glyph. */
  readonly position: Float32Array;
  /** nx, nz per glyph. */
  readonly normal: Float32Array;
  /** r, g, b per glyph, 0–255. */
  readonly color: Uint8Array;
  /** Index into GLYPH_ALPHABET (= atlas cell) per glyph. */
  readonly glyph: Uint16Array;
  /** Photo luminance under each glyph, 0–255 (see Glyph.light). */
  readonly light: Uint8Array;
  readonly lang: Int8Array;
  readonly instanceId: Int32Array;
  /** Half extents of the bounding box, for framing the camera. */
  readonly extent: { readonly x: number; readonly y: number; readonly z: number };
}

export function packGlyphs(glyphs: readonly Glyph[]): GlyphBuffers {
  const drawn = glyphs.filter((g) => g.char !== ' ');
  const n = drawn.length;
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 2);
  const color = new Uint8Array(n * 3);
  const glyph = new Uint16Array(n);
  const light = new Uint8Array(n);
  const lang = new Int8Array(n);
  const instanceId = new Int32Array(n);
  const extent = { x: 0, y: 0, z: 0 };

  drawn.forEach((g, i) => {
    position.set([g.x, g.y, g.z], i * 3);
    normal.set([g.nx, g.nz], i * 2);
    color.set(g.color, i * 3);
    const ci = ALPHABET_INDEX.get(g.char);
    if (ci === undefined) throw new Error(`Character not in the glyph alphabet: ${g.char}`);
    glyph[i] = ci;
    light[i] = Math.round(Math.min(1, Math.max(0, g.light)) * 255);
    lang[i] = g.lang;
    instanceId[i] = g.instanceId;
    extent.x = Math.max(extent.x, Math.abs(g.x));
    extent.y = Math.max(extent.y, Math.abs(g.y));
    extent.z = Math.max(extent.z, Math.abs(g.z));
  });

  return { count: n, position, normal, color, glyph, light, lang, instanceId, extent };
}

/** The typed arrays inside, for postMessage transfer lists. */
export function transferables(b: GlyphBuffers): ArrayBuffer[] {
  return [b.position, b.normal, b.color, b.glyph, b.light, b.lang, b.instanceId].map(
    (a) => a.buffer as ArrayBuffer,
  );
}

export function langAt(b: GlyphBuffers, i: number): Lang {
  return (b.lang[i] ?? -1) as Lang;
}
