import {
  FREE_CALENDAR_SIGNUP_TERMS,
  welcomeSignupPrimaryProvider,
} from "./welcome-account-choice.util";
import { describe, expect, it } from "bun:test";

describe("welcome-account-choice.util", () => {
  it("prefers Google for the signup primary when sign-in providers include it", () => {
    expect(welcomeSignupPrimaryProvider(["microsoft", "google"])).toBe(
      "google",
    );
    expect(welcomeSignupPrimaryProvider(["google"])).toBe("google");
    expect(welcomeSignupPrimaryProvider(["microsoft"])).toBe("microsoft");
    expect(welcomeSignupPrimaryProvider([])).toBeNull();
  });

  it("states that Calendar is free without a card", () => {
    expect(FREE_CALENDAR_SIGNUP_TERMS).toBe("Free Calendar. No card required.");
  });
});
