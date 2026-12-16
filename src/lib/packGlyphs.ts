import type { Glyph, Lang } from './types';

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
  /** Index into `chars` per glyph. */
  readonly glyph: Uint16Array;
  readonly lang: Int8Array;
  readonly instanceId: Int32Array;
  /** Every distinct character drawn, in first-seen order. */
  readonly chars: readonly string[];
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
  const lang = new Int8Array(n);
  const instanceId = new Int32Array(n);
  const chars: string[] = [];
  const charIndex = new Map<string, number>();
  const extent = { x: 0, y: 0, z: 0 };

  drawn.forEach((g, i) => {
    position.set([g.x, g.y, g.z], i * 3);
    normal.set([g.nx, g.nz], i * 2);
    color.set(g.color, i * 3);
    let ci = charIndex.get(g.char);
    if (ci === undefined) {
      ci = chars.length;
      chars.push(g.char);
      charIndex.set(g.char, ci);
    }
    glyph[i] = ci;
    lang[i] = g.lang;
    instanceId[i] = g.instanceId;
    extent.x = Math.max(extent.x, Math.abs(g.x));
    extent.y = Math.max(extent.y, Math.abs(g.y));
    extent.z = Math.max(extent.z, Math.abs(g.z));
  });

  return { count: n, position, normal, color, glyph, lang, instanceId, chars, extent };
}

/** The typed arrays inside, for postMessage transfer lists. */
export function transferables(b: GlyphBuffers): ArrayBuffer[] {
  return [b.position, b.normal, b.color, b.glyph, b.lang, b.instanceId].map(
    (a) => a.buffer as ArrayBuffer,
  );
}

export function langAt(b: GlyphBuffers, i: number): Lang {
  return (b.lang[i] ?? -1) as Lang;
}
