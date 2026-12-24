import { canonicalInboxEmail } from "@core/util/referral-email.util";
import { describe, expect, it } from "bun:test";

describe("canonicalInboxEmail", () => {
  it("folds Gmail dots, tags and googlemail.com into one inbox", () => {
    expect(canonicalInboxEmail(" J.O.E.Smith+promo@GoogleMail.com ")).toBe(
      "joesmith@gmail.com",
    );
  });

  it("keeps dots on other domains but drops tags", () => {
    expect(canonicalInboxEmail("first.last+x@example.com")).toBe(
      "first.last@example.com",
    );
  });
});
