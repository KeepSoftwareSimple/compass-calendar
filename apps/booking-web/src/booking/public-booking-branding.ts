import { type CSSProperties } from "react";
import { type BookingBranding } from "@core/types/booking-branding.contracts";
import { brandAccentPalette } from "@core/util/brand-color.util";
import { colors, lightColors } from "@web/common/styles/colors";

const isDarkTheme = (): boolean =>
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "dark-abyss";

/**
 * The host's color as accent variables for the guest page. The color is
 * shifted toward readable on the guest's theme, so a pale brand color still
 * gives readable links, borders and button text.
 */
export const publicBookingBrandStyle = (
  branding: BookingBranding | null | undefined,
): CSSProperties | undefined => {
  if (!branding?.accentColor) {
    return undefined;
  }
  const palette = brandAccentPalette(
    branding.accentColor,
    isDarkTheme() ? colors.background : lightColors.background,
  );
  return {
    "--accent": palette.accent,
    "--accent-hover": palette.accentHover,
    "--accent-strong": palette.accentStrong,
    "--on-accent": palette.onAccent,
  } as CSSProperties;
};
