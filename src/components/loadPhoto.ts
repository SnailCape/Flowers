import type { PhotoSource } from '../store/useBouquetStore';

export class PhotoError extends Error {}

/** Decode an image file in the browser (respecting EXIF rotation). Nothing is uploaded. */
export async function loadPhoto(file: File): Promise<PhotoSource> {
  if (!file.type.startsWith('image/')) {
    throw new PhotoError('That file isn’t an image. Choose a JPG, PNG or WebP photo.');
  }
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('This photo couldn’t be read. Try a JPG, PNG or WebP version of it.');
  }
}
