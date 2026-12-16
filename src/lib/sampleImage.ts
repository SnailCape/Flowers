import { CELL_H, type CellGrid } from './types';

export const MIN_ROWS = 10;

/** Grid size for an image: cells are 1 wide and CELL_H tall. */
export function gridSize(imgW: number, imgH: number, cols: number): { cols: number; rows: number } {
  const c = Math.max(1, Math.round(cols));
  const rows = Math.max(MIN_ROWS, Math.round((c * (imgH / imgW)) / CELL_H));
  return { cols: c, rows };
}

export interface ImageLike {
  readonly width: number;
  readonly height: number;
}

/** The subset of a 2D context sampleImage needs (lets tests pass a stub). */
export interface SamplingContext {
  imageSmoothingEnabled: boolean;
  imageSmoothingQuality: ImageSmoothingQuality;
  clearRect(x: number, y: number, w: number, h: number): void;
  drawImage(image: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
  getImageData(sx: number, sy: number, sw: number, sh: number): { data: Uint8ClampedArray };
}

export type ContextFactory = (w: number, h: number) => SamplingContext;

/** Default factory: OffscreenCanvas (works in workers) or a DOM canvas. */
export const createSamplingContext: ContextFactory = (w, h) => {
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas is not available');
  return ctx as SamplingContext;
};

/**
 * Draw the image onto a canvas `cols` cells wide and read back one RGBA value
 * per cell (the browser's downscale averages the pixels inside each cell).
 */
export function sampleImage(
  image: CanvasImageSource & ImageLike,
  cols: number,
  createContext: ContextFactory = createSamplingContext,
): CellGrid {
  const size = gridSize(image.width, image.height, cols);
  const ctx = createContext(size.cols, size.rows);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, size.cols, size.rows);
  ctx.drawImage(image, 0, 0, size.cols, size.rows);
  const { data } = ctx.getImageData(0, 0, size.cols, size.rows);
  return { ...size, data: new Uint8ClampedArray(data) };
}
