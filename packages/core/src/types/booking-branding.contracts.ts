import { z } from "zod/v4";

/** A host's accent color as `#rrggbb`, stored lower case. */
export const BookingBrandColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, { message: "Use a color like #2563eb" })
  .transform((color) => color.toLowerCase());
export type BookingBrandColor = z.infer<typeof BookingBrandColorSchema>;

/**
 * Longest logo data URL we store, in characters. The web client shrinks
 * uploads to a small raster first, so real logos land far below this; the
 * cap keeps the public page response small and under the JSON body limit.
 */
export const BOOKING_LOGO_MAX_LENGTH = 120_000;

/**
 * A small raster image inlined as a data URL. Raster only (no SVG), so the
 * stored value can never carry script; it is only ever used as an `img` src.
 */
export const BOOKING_LOGO_DATA_URL_PATTERN =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const BookingLogoSchema = z
  .string()
  .max(BOOKING_LOGO_MAX_LENGTH, { message: "That image is too large" })
  .regex(BOOKING_LOGO_DATA_URL_PATTERN, {
    message: "Use a PNG, JPEG, or WebP image",
  });
export type BookingLogo = z.infer<typeof BookingLogoSchema>;

/** What guests see: the host's color and logo. Null means Compass default. */
export const BookingBrandingSchema = z.strictObject({
  accentColor: BookingBrandColorSchema.nullable().default(null),
  logo: BookingLogoSchema.nullable().default(null),
});
export type BookingBranding = z.infer<typeof BookingBrandingSchema>;

export const PutBookingBrandingInputSchema = BookingBrandingSchema;
export type PutBookingBrandingInput = z.infer<
  typeof PutBookingBrandingInputSchema
>;

export const EMPTY_BOOKING_BRANDING: BookingBranding = {
  accentColor: null,
  logo: null,
};

export const hasBookingBranding = (
  branding: BookingBranding | null | undefined,
): branding is BookingBranding =>
  branding != null && (branding.accentColor != null || branding.logo != null);
