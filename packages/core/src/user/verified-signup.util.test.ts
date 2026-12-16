import { ownsEmail } from "@core/user/verified-signup.util";
import { describe, expect, it } from "bun:test";

describe("ownsEmail", () => {
  it("is false for a password signup that hasn't confirmed", () => {
    expect(ownsEmail({})).toBe(false);
  });

  it("is true once the address is confirmed", () => {
    expect(ownsEmail({ emailConfirmedAt: new Date() })).toBe(true);
  });

  it("is true for a provider login", () => {
    expect(ownsEmail({ google: { googleId: "g-1", picture: "" } })).toBe(true);
    expect(
      ownsEmail({
        identities: [
          {
            provider: "microsoft",
            subjectId: "m-1",
            email: "person@example.com",
            linkedAt: new Date(),
          },
        ],
      }),
    ).toBe(true);
    expect(
      ownsEmail({
        identities: [
          {
            provider: "apple",
            subjectId: "a-1",
            email: "person@icloud.com",
            linkedAt: new Date(),
          },
        ],
      }),
    ).toBe(true);
  });
});
