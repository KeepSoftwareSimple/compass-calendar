import { startMastheadClock } from "@web/landing/marketing/masthead-clock";
import { describe, expect, it } from "bun:test";

describe("startMastheadClock", () => {
  it("shows the day, date and time like the homepage clock", () => {
    const el = document.createElement("span");
    const stop = startMastheadClock(el);
    stop();
    expect(el.textContent).toMatch(
      /^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d{1,2}:\d{2}\s[AP]M$/,
    );
  });
});
