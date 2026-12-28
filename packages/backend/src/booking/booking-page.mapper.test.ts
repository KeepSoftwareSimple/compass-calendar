import { buildBookAgainUrl } from "@backend/booking/booking-page.mapper";
import { describe, expect, it } from "bun:test";

const guest = { guestName: "Ada Lovelace", guestEmail: "ada@example.com" };
const page = {
  durationMinutes: 30 as const,
  meetingTypes: [
    { id: "default", label: "Intro", durationMinutes: 30 as const },
    { id: "type-deep", label: "Deep dive", durationMinutes: 60 as const },
  ],
};

describe("buildBookAgainUrl", () => {
  it("keeps the meeting type and fills in the guest's name and email", () => {
    const url = new URL(
      buildBookAgainUrl("host-page", page, {
        ...guest,
        meetingTypeId: "type-deep",
      }),
    );
    expect(url.pathname).toBe("/meet/host-page");
    expect(url.searchParams.get("type")).toBe("type-deep");
    expect(url.searchParams.get("name")).toBe("Ada Lovelace");
    expect(url.searchParams.get("email")).toBe("ada@example.com");
  });

  it("drops a meeting type the page no longer offers", () => {
    const url = new URL(
      buildBookAgainUrl("host-page", page, { ...guest, meetingTypeId: "gone" }),
    );
    expect(url.searchParams.has("type")).toBe(false);
    expect(url.searchParams.get("name")).toBe("Ada Lovelace");
  });
});
