import { withSenderDisplayName } from "@backend/email/providers/sender-name.util";
import { describe, expect, it } from "bun:test";

describe("withSenderDisplayName", () => {
  it("replaces the display name and keeps the address", () => {
    expect(
      withSenderDisplayName(
        "Compass <hello@mail.compasscalendar.com>",
        "Tyler from Compass",
      ),
    ).toBe("Tyler from Compass <hello@mail.compasscalendar.com>");
    expect(
      withSenderDisplayName(
        "hello@mail.compasscalendar.com",
        "Ana via Compass",
      ),
    ).toBe("Ana via Compass <hello@mail.compasscalendar.com>");
  });

  it("drops characters that could break the From header", () => {
    expect(
      withSenderDisplayName(
        "hello@mail.compasscalendar.com",
        'Eve <eve@x.com>\r\nBcc: a@b.com "via" Compass',
      ),
    ).toBe(
      "Eve eve x.com Bcc a b.com via Compass <hello@mail.compasscalendar.com>",
    );
  });

  it("falls back to the bare address when nothing usable is left", () => {
    expect(
      withSenderDisplayName("hello@mail.compasscalendar.com", " <> "),
    ).toBe("hello@mail.compasscalendar.com");
  });
});
