import { parseReferralCode } from "@core/util/referral-code.util";
import { describe, expect, it } from "bun:test";

describe("parseReferralCode", () => {
  it("accepts valid codes in any case", () => {
    expect(parseReferralCode("abcd2345")).toBe("ABCD2345");
    expect(parseReferralCode(" ABCD2345 ")).toBe("ABCD2345");
  });

  it("rejects malformed codes", () => {
    expect(parseReferralCode("")).toBeNull();
    expect(parseReferralCode("<script>")).toBeNull();
    expect(parseReferralCode("SHORT")).toBeNull();
    expect(parseReferralCode("00000000")).toBeNull();
  });
});
