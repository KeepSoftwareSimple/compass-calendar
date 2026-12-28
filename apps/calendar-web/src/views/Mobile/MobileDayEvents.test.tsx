import "@testing-library/jest-dom";
import userEvent from "@testing-library/user-event";
import { EventScheduleSchema } from "@core/types/event.contracts";
import dayjs from "@core/util/date/dayjs";
import { render, screen } from "@web/__tests__/__mocks__/mock.render";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { MobileDayEvents } from "@web/views/Mobile/MobileDayEvents";
import { describe, expect, it } from "bun:test";

describe("MobileDayEvents", () => {
  it("shows today's events and steps between days", async () => {
    const today = dayjs().tz(getEffectiveTimeZone()).startOf("day");
    const standup = createMockEvent({
      content: { kind: "details", title: "Standup", description: "" },
      schedule: EventScheduleSchema.parse({
        kind: "timed",
        start: today.hour(9).format(),
        end: today.hour(9).minute(30).format(),
        timeZone: "UTC",
      }),
    });
    const user = userEvent.setup();
    render(<MobileDayEvents />, { events: [standup] });

    expect(
      screen.getByRole("heading", { name: `Today, ${today.format("MMM D")}` }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Standup")).toBeInTheDocument();
    expect(screen.getByText("9:00 AM to 9:30 AM")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(
      screen.getByRole("heading", {
        name: today.add(1, "day").format("ddd, MMM D"),
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Standup")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Back to today" }));
    expect(
      screen.getByRole("heading", { name: `Today, ${today.format("MMM D")}` }),
    ).toBeInTheDocument();
  });
});
