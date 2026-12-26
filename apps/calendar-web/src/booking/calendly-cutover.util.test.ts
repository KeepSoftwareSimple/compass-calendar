import {
  cutoverPlacementUrl,
  makeCutoverDraft,
  updateCutoverDraft,
} from "@web/booking/calendly-cutover.util";
import { describe, expect, test } from "bun:test";

const input = {
  calendlyUrl: "https://calendly.com/solo/discovery",
  compassUrl: "https://www.compasscalendar.com/meet/solo",
  placement: "website",
} as const;

describe("Calendly cutover draft", () => {
  test("records a single placement and retains both URLs for manual rollback", () => {
    const draft = makeCutoverDraft(input)!;
    expect(draft.placement).toBe("website");
    expect(cutoverPlacementUrl(draft)).toBe(input.calendlyUrl);
    expect(updateCutoverDraft(draft, "record-switch")).toBe(draft);

    const checked = updateCutoverDraft(draft, "confirm-guest-view");
    const switched = updateCutoverDraft(checked, "record-switch");
    expect(cutoverPlacementUrl(switched)).toBe(input.compassUrl);
    expect(switched.calendlyUrl).toBe(input.calendlyUrl);
    expect(draft.switched).toBe(false);

    const restored = updateCutoverDraft(switched, "record-rollback");
    expect(cutoverPlacementUrl(restored)).toBe(input.calendlyUrl);
    expect(restored).toEqual(draft);
    expect(updateCutoverDraft(restored, "record-switch")).toBe(restored);
  });

  test("accepts a public profile link for a profile-level cutover", () => {
    expect(
      makeCutoverDraft({ ...input, calendlyUrl: "https://calendly.com/solo" })
        ?.calendlyUrl,
    ).toBe("https://calendly.com/solo");
  });

  test("accepts a stable meeting type link without dropping its type", () => {
    const compassUrl = `${input.compassUrl}?type=discovery`;
    expect(makeCutoverDraft({ ...input, compassUrl })?.compassUrl).toBe(
      compassUrl,
    );
  });

  test.each([
    "https://calendly.com.example.org/solo/discovery",
    "https://name:secret@calendly.com/solo/discovery",
    "https://calendly.com/solo/discovery?email=guest%40example.com",
    "https://calendly.com/solo/discovery#private",
    "https://calendly.com/d/signed-slug",
    "https://calendly.com/login",
    "https://calendly.com/reschedule",
    "https://calendly.com/reschedulings/private",
    "https://calendly.com/solo/other/../discovery",
    "https://calendly.com/solo/%2fdiscovery",
  ])("rejects unsupported or private Calendly URLs", (calendlyUrl) => {
    expect(makeCutoverDraft({ ...input, calendlyUrl })).toBeNull();
  });

  test.each([
    "https://compasscalendar.com.example.org/meet/solo",
    "http://compasscalendar.com/meet/solo",
    "https://compasscalendar.com/meet/solo?token=secret",
    "https://compasscalendar.com/meet/solo?type=a&token=secret",
    "https://compasscalendar.com/meet/cancel/reservation",
    "https://compasscalendar.com/meet/reschedule/reservation",
    "https://compasscalendar.com/meet/p",
    "https://compasscalendar.com/meet/solo--guest",
    "https://compasscalendar.com/meet/solo/extra",
  ])("rejects unsupported or private Compass URLs", (compassUrl) => {
    expect(makeCutoverDraft({ ...input, compassUrl })).toBeNull();
  });
});
