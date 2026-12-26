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

describe("hidden meeting types", () => {
  const hiddenIntro = { ...intro, hidden: true };
  const hiddenPage = {
    durationMinutes: 15 as const,
    meetingTypes: [hiddenIntro, deep],
  };

  it("lists only visible types and defaults to the first visible one", () => {
    const selection = selectPublicMeetingType(hiddenPage, undefined);
    expect(selection?.selected.id).toBe("deep-dive");
    expect(selection?.listed.map((type) => type.id)).toEqual(["deep-dive"]);
    expect(
      optionalMeetingTypeId([hiddenIntro, deep], "deep-dive"),
    ).toBeUndefined();
  });

  it("books a hidden type from its own link and lists only that type", () => {
    const selection = selectPublicMeetingType(hiddenPage, "intro");
    expect(selection?.selected.id).toBe("intro");
    expect(selection?.listed.map((type) => type.id)).toEqual(["intro"]);
    expect(optionalMeetingTypeId([hiddenIntro, deep], "intro")).toBe("intro");
  });
});

describe("paused paid bookings", () => {
  const paid = {
    ...intro,
    label: "Paid consultation",
    paymentPrice: { amountMinor: 7500, currency: "usd" as const },
  };
  const paused = {
    durationMinutes: 15 as const,
    meetingTypes: [paid, deep],
    paidBookingsPaused: true,
  };

  it("offers the visible free type on a new general link without changing a direct paid link or saved slot", () => {
    const selected = selectPublicMeetingType(paused, undefined);
    expect(selected?.selected.id).toBe("deep-dive");
    expect(selected?.requestTypeId).toBe("deep-dive");
    expect(selected?.listed.map((type) => type.id)).toEqual(["deep-dive"]);
    expect(
      selectPublicMeetingType(paused, "intro")?.selected.paymentPrice,
    ).toEqual(paid.paymentPrice);
    expect(
      selectPublicMeetingType(paused, undefined, false)?.selected.paymentPrice,
    ).toEqual(paid.paymentPrice);
  });

  it("keeps an all-paid link priced rather than inventing a free type", () => {
    const selected = selectPublicMeetingType(
      { ...paused, meetingTypes: [paid] },
      undefined,
    );
    expect(selected?.selected.paymentPrice).toEqual(paid.paymentPrice);
    expect(selected?.listed).toEqual([]);
  });
});
