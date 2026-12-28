import {
  BOOKING_TEXT_INPUT_CLASS_NAME,
  BOOKING_TEXTAREA_CLASS_NAME,
} from "@web/booking/booking-form.styles";
import { describe, expect, it } from "bun:test";

describe("booking form styles", () => {
  it("gives textareas vertical padding instead of the one-line input height", () => {
    // A fixed h-8 with no vertical padding pushed the placeholder to the
    // top edge of the cancellation policy box.
    const classes = BOOKING_TEXTAREA_CLASS_NAME.split(" ");
    expect(classes).not.toContain("h-8");
    expect(classes).toContain("py-1.5");
    expect(BOOKING_TEXT_INPUT_CLASS_NAME.split(" ")).toContain("px-2.5");
    expect(classes).toContain("px-2.5");
  });
});
