import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { HEART } from '../lib/phrases';
import { CELL_H } from '../lib/types';

/** One atlas cell in pixels; same 1 : 1.8 shape as a layout cell. */
export const CELL_PX_W = 64;
export const CELL_PX_H = Math.round(CELL_PX_W * CELL_H);
const FONT_PX = 76;
/** Every character is drawn twice: bold, and black for letters in the photo's shadows. */
export const WEIGHTS = [700, 900] as const;
const fontAt = (weight: number) =>
  `${weight} ${FONT_PX}px "Noto Sans Mono", "Noto Sans Armenian", monospace`;

export interface GlyphAtlas {
  readonly texture: CanvasTexture;
  /** Cells per row and per column of the atlas grid. */
  readonly gridCols: number;
  readonly gridRows: number;
  /** Atlas cell index per character (bold); the black version is `chars` cells later. */
  readonly index: ReadonlyMap<string, number>;
  /** Cells per weight: add it to a cell index for the heavier weight. */
  readonly perWeight: number;
  readonly canvas: HTMLCanvasElement;
}

/** Load the art fonts for exactly the characters we will draw. */
export async function loadArtFonts(chars: readonly string[]): Promise<void> {
  const text = chars.join('');
  await Promise.all(
    WEIGHTS.flatMap((w) => [
      document.fonts.load(`${w} ${FONT_PX}px "Noto Sans Mono"`, text),
      document.fonts.load(`${w} ${FONT_PX}px "Noto Sans Armenian"`, text),
    ]),
  );
  await document.fonts.ready;
}

/**
 * Draw every character white on transparent into a grid of cells. The shader
 * tints each letter with its own color, so one atlas serves every glyph.
 */
export function buildGlyphAtlas(chars: readonly string[]): GlyphAtlas {
  const perWeight = chars.length;
  const n = Math.max(1, perWeight * WEIGHTS.length);
  const gridCols = Math.ceil(Math.sqrt(n * (CELL_PX_H / CELL_PX_W)));
  const gridRows = Math.ceil(n / gridCols);
  const canvas = document.createElement('canvas');
  canvas.width = gridCols * CELL_PX_W;
  canvas.height = gridRows * CELL_PX_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const index = new Map<string, number>();
  chars.forEach((ch, i) => index.set(ch, i));
  WEIGHTS.forEach((weight, wi) => {
    ctx.font = fontAt(weight);
    chars.forEach((ch, ci) => {
      const i = wi * perWeight + ci;
      const cx = (i % gridCols) * CELL_PX_W + CELL_PX_W / 2;
      const cy = Math.floor(i / gridCols) * CELL_PX_H + CELL_PX_H / 2;
      if (ch === HEART) {
        // The heavier ♥ is a little fuller.
        drawHeart(ctx, cx, cy, CELL_PX_W * (wi === 0 ? 0.78 : 0.86));
        return;
      }
      // Squeeze glyphs that are wider than a cell (some Armenian letters).
      const w = ctx.measureText(ch).width;
      const sx = w > CELL_PX_W * 0.92 ? (CELL_PX_W * 0.92) / w : 1;
      ctx.save();
      ctx.translate(cx, cy + FONT_PX * 0.04);
      ctx.scale(sx, 1);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return { texture, gridCols, gridRows, index, perWeight, canvas };
}

/** A ♥ as a path, so no emoji font is involved and it tints like the letters. */
function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const s = size / 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.85);
  ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.05, cx - s * 0.75, cy - s * 0.95, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.75, cy - s * 0.95, cx + s * 1.25, cy + s * 0.05, cx, cy + s * 0.85);
  ctx.fill();
}
