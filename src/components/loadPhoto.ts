import type { PhotoSource } from '../store/useBouquetStore';

export class PhotoError extends Error {}

/**
 * Longest side a photo is kept at. The bouquet samples at most 160 letters
 * across, so this is plenty, and a 48 MP phone photo drops from ~190 MB in
 * memory to ~12 MB, which also keeps the Detail slider quick.
 */
export const PHOTO_MAX_SIDE = 2048;

/** Size that fits within max on its longest side (never enlarged). */
export function fitWithin(width: number, height: number, max: number) {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** Decode an image file in the browser (respecting EXIF rotation). Nothing is uploaded. */
export async function loadPhoto(file: File): Promise<PhotoSource> {
  if (!file.type.startsWith('image/')) {
    throw new PhotoError('That file isn’t an image. Choose a JPG, PNG or WebP photo.');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('This photo couldn’t be read. Try a JPG, PNG or WebP version of it.');
  }
  const size = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_SIDE);
  if (size.width === bitmap.width && size.height === bitmap.height) return bitmap;

  // Shrink once, then let the full-size decode go.
  const canvas = Object.assign(document.createElement('canvas'), size);
  const ctx = canvas.getContext('2d');
  if (!ctx) return bitmap;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return canvas;
}
