import type { CellGrid, Mask } from './types';

/**
 * A bouquet that fits in a link: the flower mask, a small color palette and
 * the settings. Rebuilding from this runs the same deterministic pipeline
 * (rings → layout → glyphs), so the gift looks like the editor.
 *
 * Binary layout, then deflate-raw, then base64url:
 *   u8   format version (1)
 *   u16  cols, u16 rows
 *   u8   color step: colors are stored per step×step block of cells
 *   u8   palette size N, then N × RGB
 *   u8   settings count, then (u8 key, u8 value) pairs; unknown keys are skipped
 *   u16  caption byte length, then UTF-8 caption
 *   mask: varint run lengths, alternating background/flower, starting with background
 *   colors: one u8 palette index per block that holds any flower cell, row-major
 */

export const FORMAT_VERSION = 1;

/** Setting keys. New keys can be added without breaking old links. */
export const SETTING = {
  depth: 1,
  motion: 2,
  hearts: 3,
  /** Bit i set = language i shown. */
  visible: 4,
  /** Snow globe around the bouquet (1 = on; missing = on). */
  dome: 5,
  /** Shading slider, 0–100 (missing = none, as links made before it). */
  shade: 6,
} as const;

export interface SharedBouquet {
  readonly mask: Mask;
  /** Raw (pre-lift) colors for flower cells; background cells are transparent. */
  readonly grid: CellGrid;
  readonly settings: ReadonlyMap<number, number>;
  readonly caption: string;
}

export interface EncodeOptions {
  /** Palette size, 2–255. */
  readonly paletteSize?: number;
  /** Store one color per step×step block of cells. */
  readonly colorStep?: number;
}

export const DEFAULT_ENCODE: Required<EncodeOptions> = { paletteSize: 32, colorStep: 2 };

export class ShareError extends Error {}

// ---------------------------------------------------------------- encoding

/** The link alphabets: base64url for typed links, compact base43 for QR codes. */
export type LinkFormat = 'b' | 'c';

/** A bouquet as link text: #/b/<base64url> normally, #/c/<base43> for QR codes. */
export async function encodeBouquet(
  grid: CellGrid,
  mask: Mask,
  settings: ReadonlyMap<number, number>,
  caption: string,
  options: EncodeOptions = {},
  format: LinkFormat = 'b',
): Promise<string> {
  const bytes = await encodeBouquetBytes(grid, mask, settings, caption, options);
  return format === 'c' ? toBase43(bytes) : toBase64Url(bytes);
}

/** The compressed bytes behind a link. */
export async function encodeBouquetBytes(
  grid: CellGrid,
  mask: Mask,
  settings: ReadonlyMap<number, number>,
  caption: string,
  options: EncodeOptions = {},
): Promise<Uint8Array> {
  const { paletteSize, colorStep } = { ...DEFAULT_ENCODE, ...options };
  const { cols, rows } = mask;
  const blocks = blockColors(grid, mask, colorStep);
  const palette = medianCut(blocks.colors, paletteSize);
  const out = new ByteWriter();

  out.u8(FORMAT_VERSION);
  out.u16(cols);
  out.u16(rows);
  out.u8(colorStep);
  out.u8(palette.length);
  for (const [r, g, b] of palette) out.bytes([r, g, b]);

  const pairs = [...settings].filter(([k, v]) => k > 0 && k < 256 && v >= 0 && v < 256);
  out.u8(pairs.length);
  for (const [k, v] of pairs) out.bytes([k, v]);

  const text = new TextEncoder().encode(caption);
  out.u16(text.length);
  out.bytes(text);

  let run = 0;
  let current = 0;
  for (let i = 0; i < cols * rows; i++) {
    const v = mask.data[i] ? 1 : 0;
    if (v === current) {
      run++;
    } else {
      out.varint(run);
      current = v;
      run = 1;
    }
  }
  out.varint(run);

  for (const c of blocks.colors) out.u8(nearest(palette, c));

  return deflate(out.finish());
}

/** Average raw color of the flower cells in each block that has any. */
function blockColors(grid: CellGrid, mask: Mask, step: number) {
  const { cols, rows } = mask;
  const colors: [number, number, number][] = [];
  for (let by = 0; by < rows; by += step) {
    for (let bx = 0; bx < cols; bx += step) {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = by; y < Math.min(rows, by + step); y++) {
        for (let x = bx; x < Math.min(cols, bx + step); x++) {
          const c = y * cols + x;
          if (!mask.data[c]) continue;
          r += grid.data[c * 4] ?? 0;
          g += grid.data[c * 4 + 1] ?? 0;
          b += grid.data[c * 4 + 2] ?? 0;
          n++;
        }
      }
      if (n > 0) colors.push([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
    }
  }
  return { colors };
}

type Color = readonly [number, number, number];

/** Median-cut quantization: split the widest box at its median until there are n boxes. */
export function medianCut(colors: readonly Color[], n: number): Color[] {
  if (colors.length === 0) return [[0, 0, 0]];
  let boxes: Color[][] = [colors.slice()];
  while (boxes.length < n) {
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let lo = 255;
        let hi = 0;
        for (const c of box) {
          lo = Math.min(lo, c[ch] ?? 0);
          hi = Math.max(hi, c[ch] ?? 0);
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          best = i;
          bestChannel = ch;
        }
      }
    });
    const box = boxes[best];
    if (!box || bestRange === 0) break;
    const sorted = box.slice().sort((a, b) => (a[bestChannel] ?? 0) - (b[bestChannel] ?? 0));
    const mid = sorted.length >> 1;
    boxes = [
      ...boxes.slice(0, best),
      sorted.slice(0, mid),
      sorted.slice(mid),
      ...boxes.slice(best + 1),
    ];
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0];
    for (const c of box) for (let ch = 0; ch < 3; ch++) sum[ch] = (sum[ch] ?? 0) + (c[ch] ?? 0);
    return sum.map((s) => Math.round(s / box.length)) as unknown as Color;
  });
}

function nearest(palette: readonly Color[], c: Color): number {
  let best = 0;
  let bestD = Infinity;
  palette.forEach((p, i) => {
    const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

// ---------------------------------------------------------------- decoding

/** Grids above this size are refused, so a crafted link can't freeze the page. */
const MAX_CELLS = 400 * 400;

export async function decodeBouquet(
  data: string,
  format: LinkFormat = 'b',
): Promise<SharedBouquet> {
  let bytes: Uint8Array;
  try {
    bytes = await inflate(format === 'c' ? fromBase43(data) : fromBase64Url(data));
  } catch {
    throw new ShareError('This link looks incomplete. Ask for it to be sent again.');
  }
  const r = new ByteReader(bytes);
  const version = r.u8();
  if (version !== FORMAT_VERSION) {
    throw new ShareError('This bouquet was made with a newer version of the page.');
  }
  const cols = r.u16();
  const rows = r.u16();
  if (cols === 0 || rows === 0 || cols * rows > MAX_CELLS)
    throw new ShareError('Bad bouquet size.');
  const step = r.u8();
  if (step === 0) throw new ShareError('Bad color step.');
  const paletteSize = r.u8();
  const palette: Color[] = [];
  for (let i = 0; i < paletteSize; i++) palette.push([r.u8(), r.u8(), r.u8()]);

  const settings = new Map<number, number>();
  const nSettings = r.u8();
  for (let i = 0; i < nSettings; i++) settings.set(r.u8(), r.u8());

  const captionLength = r.u16();
  const caption = new TextDecoder().decode(r.bytes(captionLength));

  const total = cols * rows;
  const maskData = new Uint8Array(total);
  let at = 0;
  let value = 0;
  while (at < total) {
    const run = r.varint();
    if (at + run > total) throw new ShareError('Bad bouquet shape.');
    if (value) maskData.fill(1, at, at + run);
    at += run;
    value ^= 1;
  }

  const gridData = new Uint8ClampedArray(total * 4);
  for (let by = 0; by < rows; by += step) {
    for (let bx = 0; bx < cols; bx += step) {
      let any = false;
      for (let y = by; y < Math.min(rows, by + step) && !any; y++) {
        for (let x = bx; x < Math.min(cols, bx + step); x++) {
          if (maskData[y * cols + x]) {
            any = true;
            break;
          }
        }
      }
      if (!any) continue;
      const color = palette[r.u8()] ?? [0, 0, 0];
      for (let y = by; y < Math.min(rows, by + step); y++) {
        for (let x = bx; x < Math.min(cols, bx + step); x++) {
          const c = y * cols + x;
          if (!maskData[c]) continue;
          gridData.set([color[0], color[1], color[2], 255], c * 4);
        }
      }
    }
  }

  return {
    mask: { cols, rows, data: maskData },
    grid: { cols, rows, data: gridData },
    settings,
    caption,
  };
}

// ---------------------------------------------------------------- bytes

class ByteWriter {
  private buf = new Uint8Array(1024);
  private n = 0;
  private grow(k: number) {
    if (this.n + k <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.n + k));
    next.set(this.buf);
    this.buf = next;
  }
  u8(v: number) {
    this.grow(1);
    this.buf[this.n++] = v & 0xff;
  }
  u16(v: number) {
    this.u8(v >> 8);
    this.u8(v);
  }
  bytes(b: ArrayLike<number>) {
    this.grow(b.length);
    this.buf.set(b, this.n);
    this.n += b.length;
  }
  varint(v: number) {
    let x = v;
    while (x >= 0x80) {
      this.u8((x & 0x7f) | 0x80);
      x = Math.floor(x / 128);
    }
    this.u8(x);
  }
  finish(): Uint8Array {
    return this.buf.slice(0, this.n);
  }
}

class ByteReader {
  private at = 0;
  constructor(private readonly buf: Uint8Array) {}
  u8(): number {
    if (this.at >= this.buf.length) throw new ShareError('This link looks incomplete.');
    return this.buf[this.at++] ?? 0;
  }
  u16(): number {
    return (this.u8() << 8) | this.u8();
  }
  bytes(n: number): Uint8Array {
    if (this.at + n > this.buf.length) throw new ShareError('This link looks incomplete.');
    const out = this.buf.slice(this.at, this.at + n);
    this.at += n;
    return out;
  }
  varint(): number {
    let v = 0;
    let mul = 1;
    for (let i = 0; i < 5; i++) {
      const b = this.u8();
      v += (b & 0x7f) * mul;
      if (b < 0x80) return v;
      mul *= 128;
    }
    throw new ShareError('Bad bouquet shape.');
  }
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const body = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}
const deflate = (b: Uint8Array) => pipe(b, new CompressionStream('deflate-raw'));
const inflate = (b: Uint8Array) => pipe(b, new DecompressionStream('deflate-raw'));

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/**
 * QR codes store 0–9, A–Z and a few symbols ("alphanumeric mode") in 5.5 bits
 * a character, against 8 for anything else. These 43 of them are all safe in
 * a URL fragment (the QR set minus space and %), and three of them hold two
 * bytes (43³ ≥ 2¹⁶), the way Base45 (RFC 9285) does: about 23% fewer bits in
 * the code than base64url, so its squares print bigger.
 */
export const BASE43 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';

export function toBase43(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 2) {
    const hi = bytes[i] ?? 0;
    if (i + 1 < bytes.length) {
      let v = hi * 256 + (bytes[i + 1] ?? 0);
      for (let k = 0; k < 3; k++) {
        out += BASE43[v % 43];
        v = Math.floor(v / 43);
      }
    } else {
      out += (BASE43[hi % 43] ?? '') + (BASE43[Math.floor(hi / 43)] ?? '');
    }
  }
  return out;
}

export function fromBase43(text: string): Uint8Array {
  const digit = (c: string) => {
    const d = BASE43.indexOf(c);
    if (d < 0) throw new ShareError('This link has a character it should not.');
    return d;
  };
  const tail = text.length % 3;
  if (tail === 1) throw new ShareError('This link looks cut short.');
  const out = new Uint8Array(Math.floor(text.length / 3) * 2 + (tail === 2 ? 1 : 0));
  let o = 0;
  for (let i = 0; i + 2 < text.length; i += 3) {
    const v =
      digit(text[i] ?? '') + digit(text[i + 1] ?? '') * 43 + digit(text[i + 2] ?? '') * 1849;
    if (v > 0xffff) throw new ShareError('This link looks damaged.');
    out[o++] = v >> 8;
    out[o++] = v & 0xff;
  }
  if (tail === 2) {
    const v = digit(text[text.length - 2] ?? '') + digit(text[text.length - 1] ?? '') * 43;
    if (v > 0xff) throw new ShareError('This link looks damaged.');
    out[o] = v;
  }
  return out;
}
