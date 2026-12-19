import {
  BOOKING_LOGO_MAX_LENGTH,
  BookingBrandingSchema,
  hasBookingBranding,
} from "@core/types/booking-branding.contracts";

describe("BookingBrandingSchema", () => {
  it("stores colors lower case and defaults to the Compass look", () => {
    expect(BookingBrandingSchema.parse({ accentColor: "#1D4ED8" })).toEqual({
      accentColor: "#1d4ed8",
      logo: null,
    });
    expect(hasBookingBranding(BookingBrandingSchema.parse({}))).toBe(false);
  });

  it("accepts small raster logos only", () => {
    expect(
      BookingBrandingSchema.safeParse({
        logo: "data:image/webp;base64,UklGRg==",
      }).success,
    ).toBe(true);
    for (const logo of [
      "data:image/svg+xml;base64,PHN2Zz4=",
      "https://example.com/logo.png",
      `data:image/png;base64,${"A".repeat(BOOKING_LOGO_MAX_LENGTH)}`,
    ]) {
      expect(BookingBrandingSchema.safeParse({ logo }).success).toBe(false);
    }
  });

  it("rejects colors that are not six-digit hex", () => {
    for (const accentColor of ["red", "#fff", "#12345g", "url(x)"]) {
      expect(BookingBrandingSchema.safeParse({ accentColor }).success).toBe(
        false,
      );
    }
  });
});
