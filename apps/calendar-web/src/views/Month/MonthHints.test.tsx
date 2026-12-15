import { expect, it } from "bun:test";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type GridEvent } from "@web/common/types/web.event.types";
import { MonthAgenda } from "@web/views/Month/MonthAgenda";
import { MonthDateHints } from "@web/views/Month/MonthDateHints";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";

const occurrence = {
  id: "event",
  event: { isAllDay: false, title: "Briefing" } as GridEvent,
  startMinute: 540,
  endMinute: 600,
  continuesBefore: false,
  continuesAfter: false,
} satisfies MonthOccurrence;

const agendaProps = {
  date: "2027-01-02",
  occurrences: [occurrence],
  focusedId: occurrence.id,
  showLabels: false,
  onFocus: () => {},
  onOpen: () => {},
  agendaRef: null,
};

it("only teaches date creation when permitted", () => {
  const { rerender } = render(<MonthDateHints canCreate={false} />);
  expect(screen.getByText("Open day")).toBeInTheDocument();
  expect(screen.queryByText("Type a time")).not.toBeInTheDocument();
  expect(screen.queryByText("Create all-day")).not.toBeInTheDocument();

  rerender(<MonthDateHints canCreate />);
  expect(screen.getByText("Type a time")).toBeInTheDocument();
  expect(screen.getByText("Create all-day")).toBeInTheDocument();
});

it("shows event numbers immediately and keeps focus while typing", async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <MonthAgenda {...agendaProps} canNudge canAdjustDates />,
  );
  expect(
    screen.getByText("Type an event number to focus it."),
  ).toBeInTheDocument();
  expect(screen.getByText("Move event by a day")).toBeInTheDocument();
  expect(screen.getByText("Adjust dates")).toBeInTheDocument();
  await user.tab();
  const event = screen.getByRole("button", { name: /Briefing/ });
  expect(event).toHaveFocus();

  rerender(<MonthAgenda {...agendaProps} canNudge showLabels />);
  expect(
    screen.getByText("Type an event number to focus it."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /Briefing.*event number 1/i }),
  ).toHaveFocus();
  expect(screen.queryByText("Move event by a day")).not.toBeInTheDocument();

  rerender(<MonthAgenda {...agendaProps} canNudge={false} />);
  expect(screen.queryByText("Move event by a day")).not.toBeInTheDocument();
  expect(screen.queryByText("Adjust dates")).not.toBeInTheDocument();
});

it("does not advertise unavailable creation from an empty agenda", () => {
  const { rerender } = render(
    <MonthAgenda {...agendaProps} occurrences={[]} />,
  );
  expect(screen.getByText("No events.")).toBeInTheDocument();
  expect(screen.queryByText(/Type a time/)).not.toBeInTheDocument();

  rerender(<MonthAgenda {...agendaProps} occurrences={[]} canCreate />);
  expect(
    screen.getByText("No events. Type a time to add one."),
  ).toBeInTheDocument();
});
