import QRCode, { type QRCodeSegment } from 'qrcode';
import { captureBouquet } from './capture';

/**
 * Things to keep: a picture of the bouquet with its caption, and a 5 × 7 inch
 * card (300 dpi) with a QR code that opens the gift link.
 */

export const PICTURE = { width: 2400, height: 3000 } as const;
export const CARD = { width: 1500, height: 2100 } as const;
/**
 * The card's link: the same shape and letters, with 16 colors one per 4 × 4
 * block, about half the data of a full link, so the QR code's squares print
 * about 0.5 mm wide (version ~18–22 instead of ~24–31).
 */
export const CARD_ENCODE = { paletteSize: 16, colorStep: 4 } as const;

const INK = '#f6f1f3';
const SOFT = '#a39ea1';
const DISPLAY = (px: number) => `600 ${px}px Fraunces, "Noto Sans Armenian", Georgia, serif`;
const UI = (px: number) => `500 ${px}px Figtree, "Noto Sans Armenian", system-ui, sans-serif`;

export class KeepsakeError extends Error {}

/**
 * Split text into at most maxLines lines that fit maxWidth, shrinking the font
 * (to half size at most) if needed; past that, more lines at the smallest size.
 */
export function fitLines(
  measure: (text: string, px: number) => number,
  text: string,
  maxWidth: number,
  px: number,
  maxLines = 2,
): { lines: string[]; px: number } {
  const wrap = (size: number) => {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, size) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const smallest = px * 0.5;
  for (let size = px; size > smallest; size *= 0.92) {
    const lines = wrap(size);
    if (lines.length <= maxLines && lines.every((l) => measure(l, size) <= maxWidth)) {
      return { lines, px: size };
    }
  }
  return { lines: wrap(smallest), px: smallest };
}

async function fontsFor(caption: string): Promise<void> {
  await Promise.all([
    document.fonts.load(DISPLAY(100), caption || 'a'),
    document.fonts.load(UI(40), 'Scan'),
  ]);
}

function drawCaption(
  ctx: CanvasRenderingContext2D,
  caption: string,
  centerY: number,
  maxWidth: number,
  px: number,
) {
  if (!caption.trim()) return;
  const measure = (t: string, size: number) => {
    ctx.font = DISPLAY(size);
    return ctx.measureText(t).width;
  };
  const fit = fitLines(measure, caption.trim(), maxWidth, px);
  ctx.font = DISPLAY(fit.px);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = fit.px * 1.18;
  const top = centerY - ((fit.lines.length - 1) * lineH) / 2;
  fit.lines.forEach((l, i) => ctx.fillText(l, ctx.canvas.width / 2, top + i * lineH));
}

function blank(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new KeepsakeError('This browser cannot draw pictures.');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function still(width: number, height: number): HTMLCanvasElement {
  const shot = captureBouquet(width, height);
  if (!shot) throw new KeepsakeError('The bouquet is not ready yet.');
  return shot;
}

/** 2400 × 3000 (4 : 5): the whole bouquet, with the caption underneath. */
export async function makePicture(caption: string): Promise<HTMLCanvasElement> {
  await fontsFor(caption);
  const { width, height } = PICTURE;
  const band = caption.trim() ? 380 : 0;
  const { canvas, ctx } = blank(width, height);
  const shot = still(width, height - band);
  ctx.drawImage(shot, 0, 0, width, height - band);
  drawCaption(ctx, caption, height - band * 0.55, width * 0.84, 128);
  return canvas;
}

/**
 * The QR code for a compact link (…#/c/<base43>): the address part as bytes,
 * the bouquet part in alphanumeric mode, which packs it about 23% tighter.
 */
export function qrForLink(link: string) {
  const at = link.indexOf('#/c/');
  const bytes = (text: string) => new TextEncoder().encode(text);
  const segments: QRCodeSegment[] =
    at >= 0
      ? [
          { data: bytes(link.slice(0, at + 4)), mode: 'byte' },
          { data: link.slice(at + 4), mode: 'alphanumeric' },
        ]
      : [{ data: bytes(link), mode: 'byte' }];
  try {
    return QRCode.create(segments, { errorCorrectionLevel: 'L' });
  } catch {
    throw new KeepsakeError(
      'This bouquet holds too much for a QR code. Lower Detail a little and try again.',
    );
  }
}

/** 1500 × 2100, a 5 × 7 inch card at 300 dpi: bouquet, caption, and a QR code to the gift link. */
export async function makeCard(caption: string, link: string): Promise<HTMLCanvasElement> {
  await fontsFor(caption);
  const qr = qrForLink(link);
  const { width, height } = CARD;
  const { canvas, ctx } = blank(width, height);

  const shot = still(width, 1080);
  ctx.drawImage(shot, 0, 30);
  drawCaption(ctx, caption, 1185, width * 0.84, 80);

  // The QR code on a white tile: the tile is its quiet zone (4 modules a side).
  // Whole pixels per module, as many as fit in about 720 px.
  const n = qr.modules.size;
  const mod = Math.max(3, Math.floor(720 / (n + 8)));
  const tile = mod * (n + 8);
  const tileX = (width - tile) / 2;
  const tileY = 1270 + Math.max(0, (720 - tile) / 2);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(tileX, tileY, tile, tile, 28);
  ctx.fill();
  const offX = tileX + Math.floor((tile - mod * n) / 2);
  const offY = tileY + Math.floor((tile - mod * n) / 2);
  ctx.fillStyle = '#000';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) ctx.fillRect(offX + c * mod, offY + r * mod, mod, mod);
    }
  }

  ctx.font = UI(36);
  ctx.fillStyle = SOFT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Scan to watch it bloom', width / 2, Math.min(height - 40, tileY + tile + 50));
  return canvas;
}

/** Download a canvas as a PNG file. */
export async function savePng(canvas: HTMLCanvasElement, name: string): Promise<void> {
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new KeepsakeError('The picture could not be saved.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
