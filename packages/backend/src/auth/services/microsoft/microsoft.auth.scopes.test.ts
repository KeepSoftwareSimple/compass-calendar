import { MICROSOFT_SCOPES } from "@core/providers/microsoft.scopes";
import { grantedMicrosoftScopes } from "@backend/auth/services/microsoft/microsoft.auth.scopes";
import { describe, expect, it } from "bun:test";

describe("grantedMicrosoftScopes", () => {
  it("accepts the scopes exactly as requested", () => {
    expect(grantedMicrosoftScopes(MICROSOFT_SCOPES.join(" "))).toEqual([
      ...MICROSOFT_SCOPES,
    ]);
  });

  it("accepts fully qualified Graph scopes without the sign-in scopes", () => {
    expect(
      grantedMicrosoftScopes(
        "https://graph.microsoft.com/Calendars.ReadWrite https://graph.microsoft.com/User.Read",
      ),
    ).toEqual([...MICROSOFT_SCOPES]);
  });

  it("accepts Graph scopes in another case", () => {
    expect(
      grantedMicrosoftScopes(
        "openid profile email calendars.readwrite user.read",
      ),
    ).toEqual([...MICROSOFT_SCOPES]);
  });

  it("treats a missing scope as everything requested", () => {
    expect(grantedMicrosoftScopes(undefined)).toEqual([...MICROSOFT_SCOPES]);
  });

  it("rejects a grant without calendar access", () => {
    expect(() =>
      grantedMicrosoftScopes("openid profile email offline_access User.Read"),
    ).toThrow();
  });
});
