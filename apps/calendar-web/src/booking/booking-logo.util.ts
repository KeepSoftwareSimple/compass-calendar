import { BOOKING_LOGO_MAX_LENGTH } from "@core/types/booking-branding.contracts";

/** Logos show at most 48px tall; 2x covers sharp screens with room to spare. */
const LOGO_SIZES = [256, 160, 96] as const;

export const BOOKING_LOGO_ACCEPT =
  "image/png,image/jpeg,image/webp,image/svg+xml,image/gif";

export const BOOKING_LOGO_READ_ERROR =
  "Could not read that image. Try a PNG or JPEG.";

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(BOOKING_LOGO_READ_ERROR));
    };
    image.src = url;
  });

const encode = (image: HTMLImageElement, maxSide: number): string => {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) {
    throw new Error(BOOKING_LOGO_READ_ERROR);
  }
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error(BOOKING_LOGO_READ_ERROR);
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL("image/webp", 0.9);
  // Browsers without WebP encoding hand back PNG instead.
  return webp.startsWith("data:image/webp")
    ? webp
    : canvas.toDataURL("image/png");
};

/**
 * Shrinks any image the browser can draw (SVG and GIF included) to a small
 * raster data URL the server accepts. Transparency is kept.
 */
export async function shrinkBookingLogo(file: File): Promise<string> {
  const image = await loadImage(file);
  for (const size of LOGO_SIZES) {
    const dataUrl = encode(image, size);
    if (dataUrl.length <= BOOKING_LOGO_MAX_LENGTH) {
      return dataUrl;
    }
  }
  throw new Error("That image is too detailed. Try a simpler logo.");
}
