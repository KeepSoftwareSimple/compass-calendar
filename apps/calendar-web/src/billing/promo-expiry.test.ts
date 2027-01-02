import { isPromoExpired } from "@web/billing/promo-expiry";
import { describe, expect, it } from "bun:test";

describe("isPromoExpired", () => {
  it("ends AHAB30 at 11:59 PM MT on Jan 2, 2027", () => {
    expect(isPromoExpired("AHAB30", Date.parse("2027-01-03T06:58:59Z"))).toBe(
      false,
    );
    expect(isPromoExpired("AHAB30", Date.parse("2027-01-03T06:59:00Z"))).toBe(
      true,
    );
  });

  it("leaves codes without an end date alone", () => {
    expect(isPromoExpired("SOMECODE", Date.parse("2030-01-01T00:00:00Z"))).toBe(
      false,
    );
  });
});
