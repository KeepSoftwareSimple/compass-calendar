import {
  bookingInlineEmbedHtml,
  bookingWebsiteButtonHtml,
} from "@web/booking/booking-website-button.util";
import { describe, expect, it } from "bun:test";

describe("bookingWebsiteButtonHtml", () => {
  it("links to the meeting page in a new tab", () => {
    const html = bookingWebsiteButtonHtml(
      "https://www.compasscalendar.com/meet/ada",
    );
    expect(html).toStartWith(
      '<a href="https://www.compasscalendar.com/meet/ada" target="_blank" rel="noopener"',
    );
    expect(html).toEndWith(">Book a time</a>");
  });

  it("escapes characters that would break the attribute", () => {
    const html = bookingWebsiteButtonHtml(
      'https://www.compasscalendar.com/meet/ada?type=a&x="y"',
    );
    expect(html).toContain(
      'href="https://www.compasscalendar.com/meet/ada?type=a&amp;x=&quot;y&quot;"',
    );
  });
});

describe("bookingInlineEmbedHtml", () => {
  it("frames the meeting page full width with no border", () => {
    expect(
      bookingInlineEmbedHtml("https://www.compasscalendar.com/meet/ada"),
    ).toBe(
      '<iframe src="https://www.compasscalendar.com/meet/ada" title="Book a time" style="width:100%;min-height:720px;border:0" loading="lazy"></iframe>',
    );
  });

  it("escapes characters that would break the attribute", () => {
    const html = bookingInlineEmbedHtml(
      'https://www.compasscalendar.com/meet/ada?type=a&x="y"',
    );
    expect(html).toContain(
      'src="https://www.compasscalendar.com/meet/ada?type=a&amp;x=&quot;y&quot;"',
    );
  });
});
