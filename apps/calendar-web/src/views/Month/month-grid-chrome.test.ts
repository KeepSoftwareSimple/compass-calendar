import {
  type Calendar,
  getCalendarCapabilities,
} from "@core/types/calendar.contracts";
import { CalendarIdSchema } from "@core/types/domain-primitives";
import { type GridEvent } from "@web/common/types/web.event.types";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import { pastEventFill } from "@web/grid/components/grid-event-card-shell";
import { monthEventCardFill } from "@web/views/Month/month-grid-chrome";
import { expect, it } from "bun:test";

const calendarId = CalendarIdSchema.parse(createObjectIdString());

it("prefers the event palette over a pale calendar background for month marks", () => {
  const { bgColor: fill } = monthEventCardFill(
    new Map<Calendar["id"], Calendar>([
      [
        calendarId,
        {
          id: calendarId,
          name: "Personal",
          description: "",
          timeZone: null,
          foregroundColor: "#000000",
          backgroundColor: "#ffffff",
          provider: "google",
          access: "owner",
          capabilities: getCalendarCapabilities("owner"),
          isPrimary: false,
          isVisible: true,
          isActive: true,
          accountEmail: "host@example.com",
        },
      ],
    ]),
    {
      calendarId,
      color: "blue",
      title: "Team sync",
    } as GridEvent,
  );
  expect(fill).not.toBe("#ffffff");
  expect(fill.toLowerCase()).toMatch(/blue|#[0-9a-f]{6}/);
});

it("keeps full color until the event is past, then dims it like week cards", () => {
  const event = { color: "blue", title: "Trip" } as GridEvent;
  const current = monthEventCardFill(new Map(), event).bgColor;
  const past = monthEventCardFill(new Map(), event, true).bgColor;
  expect(past).toBe(pastEventFill(current));
  expect(past).not.toBe(current);
});
