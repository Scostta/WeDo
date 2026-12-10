/** Side of a profile photo, in px: crisp at the biggest avatar (48 px) on a 3× screen, and a few KB. */
export const PHOTO_SIZE = 256;

/** The centered square of a w × h image: what a round avatar shows of it. */
export function centerSquare(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side };
}

/**
 * A profile photo from the camera or the gallery, made in the browser: its
 * centered square at PHOTO_SIZE, as JPEG. Redrawing it drops the EXIF data
 * (where it was taken). Throws if the browser can't read the image.
 */
export async function toProfilePhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { x, y, side } = centerSquare(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, x, y, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/jpeg", 0.85),
  );
}
