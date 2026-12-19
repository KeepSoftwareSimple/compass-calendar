import {
  bookingExitLinkProps,
  isBookingPageFramed,
} from "@booking-web/common/embed/booking-frame";
import { describe, expect, it } from "bun:test";

describe("isBookingPageFramed", () => {
  it("is false for a top-level page", () => {
    const win = {};
    expect(isBookingPageFramed({ self: win, top: win })).toBe(false);
  });

  it("is true inside an iframe", () => {
    expect(isBookingPageFramed({ self: {}, top: {} })).toBe(true);
  });

  it("is true when the browser blocks reading the top window", () => {
    const win = {
      self: {},
      get top(): unknown {
        throw new Error("blocked");
      },
    };
    expect(isBookingPageFramed(win)).toBe(true);
  });

  it("is false in the test document", () => {
    expect(isBookingPageFramed()).toBe(false);
  });
});

describe("bookingExitLinkProps", () => {
  it("opens exit links in a new tab inside a frame", () => {
    expect(bookingExitLinkProps(true)).toEqual({
      target: "_blank",
      rel: "noopener",
    });
  });

  it("leaves exit links alone on a top-level page", () => {
    expect(bookingExitLinkProps(false)).toEqual({});
  });
});
