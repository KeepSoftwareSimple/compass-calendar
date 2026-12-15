import {
  optionalMeetingTypeId,
  selectPublicMeetingType,
} from "@booking-web/booking/public-booking-meeting-types";
import { describe, expect, it } from "bun:test";

const intro = {
  id: "intro",
  label: "Intro call",
  durationMinutes: 15 as const,
};
const deep = {
  id: "deep-dive",
  label: "Deep dive",
  durationMinutes: 60 as const,
};
const page = { durationMinutes: 15 as const, meetingTypes: [intro, deep] };

describe("optionalMeetingTypeId", () => {
  it("omits type #1 and keeps every other id", () => {
    expect(optionalMeetingTypeId([intro, deep], "intro")).toBeUndefined();
    expect(optionalMeetingTypeId([intro, deep], "deep-dive")).toBe("deep-dive");
  });
});

describe("selectPublicMeetingType", () => {
  it("only omits the type id for an untyped link", () => {
    expect(
      selectPublicMeetingType(page, undefined)?.requestTypeId,
    ).toBeUndefined();
    expect(selectPublicMeetingType(page, "intro")?.requestTypeId).toBe("intro");
    expect(selectPublicMeetingType(page, "deep-dive")?.requestTypeId).toBe(
      "deep-dive",
    );
    expect(selectPublicMeetingType(page, "gone")).toBeNull();
  });
});
