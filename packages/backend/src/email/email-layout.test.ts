import {
  extractLinksFromRenderedEmail,
  renderWelcomeEmail,
} from "@backend/email/email-layout";
import { describe, expect, it } from "bun:test";

describe("renderWelcomeEmail", () => {
  it("renders list-unsubscribe footer links when unsubscribe urls are provided", () => {
    const rendered = renderWelcomeEmail(
      "cmd-k",
      {
        subject: "Hello",
        paragraphs: ["One"],
        cta: { label: "Go", href: "https://app.example.com/start" },
      },
      {
        httpsUrl: "https://api.example.com/api/email/unsubscribe?token=abc",
        listUnsubscribeHeader:
          "<mailto:unsubscribe@mail.example.com>, <https://api.example.com/api/email/unsubscribe?token=abc>",
      },
    );

    expect(rendered.html).toContain("Unsubscribe");
    expect(rendered.html).toContain("token=abc");
    expect(rendered.text).toContain("Unsubscribe:");
  });

  it("renders html and text parts with utm-tagged links", () => {
    const rendered = renderWelcomeEmail("cmd-k", {
      subject: "Hello",
      paragraphs: ["One", "Two"],
      cta: {
        label: "Go",
        href: "https://app.example.com/start",
      },
    });

    expect(rendered.subject).toBe("Hello");
    const links = extractLinksFromRenderedEmail(rendered.html, rendered.text);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toContain("utm_source=email");
      expect(link).toContain("utm_campaign=welcome");
      expect(link).toContain("utm_content=cmd-k");
    }
  });

  it("reads like a personal note: greeting, sign-off, no heading or button", () => {
    const rendered = renderWelcomeEmail(
      "confirmation",
      {
        subject: "Hello",
        paragraphs: ["One"],
        cta: { label: "Manage notifications", href: "https://app.example.com" },
      },
      undefined,
      "Ada",
    );

    expect(rendered.text.split("\n\n")).toEqual([
      "Hey Ada,",
      "One",
      "Manage notifications: https://app.example.com?utm_source=email&utm_medium=email&utm_campaign=welcome&utm_content=confirmation",
      "Tyler",
    ]);
    expect(rendered.html).not.toContain("<h1");
    expect(rendered.html).not.toContain("background:#2563eb");
    expect(
      renderWelcomeEmail("x", {
        subject: "s",
        paragraphs: [],
        cta: { label: "l", href: "h" },
      }).text,
    ).toStartWith("Hey there,");
  });

  it("links the CTA inline when a paragraph already names it", () => {
    const rendered = renderWelcomeEmail("confirmation", {
      subject: "Hello",
      paragraphs: ["Pause them in Settings > Notifications."],
      cta: {
        label: "Settings > Notifications",
        href: "https://app.example.com",
      },
    });
    const href =
      "https://app.example.com?utm_source=email&utm_medium=email&utm_campaign=welcome&utm_content=confirmation";

    expect(rendered.text.split("\n\n")).toEqual([
      "Hey there,",
      `Pause them in Settings > Notifications (${href}).`,
      "Tyler",
    ]);
    expect(rendered.html).toContain(
      `Pause them in <a href="${href.replaceAll("&", "&amp;")}"`,
    );
    expect(rendered.html.match(/<a /g)).toHaveLength(1);
  });
});
