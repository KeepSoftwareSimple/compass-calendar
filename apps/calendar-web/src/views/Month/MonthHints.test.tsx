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
  expect(screen.getByText("Open details")).toBeInTheDocument();
  expect(screen.getByText("Move event by a day")).toBeInTheDocument();
  expect(screen.getByText("Adjust dates")).toBeInTheDocument();
  await user.tab();
  const event = screen.getByRole("button", { name: /Briefing/ });
  expect(event).toHaveFocus();

  rerender(<MonthAgenda {...agendaProps} canNudge showLabels />);
  expect(
    screen.getByRole("button", { name: /Briefing.*event number 1/i }),
  ).toHaveFocus();
  expect(screen.queryByText("Move event by a day")).not.toBeInTheDocument();

  rerender(<MonthAgenda {...agendaProps} canNudge={false} />);
  expect(screen.queryByText("Move event by a day")).not.toBeInTheDocument();
  expect(screen.queryByText("Adjust dates")).not.toBeInTheDocument();

  rerender(<MonthAgenda {...agendaProps} focusedId={null} />);
  expect(screen.queryByText("Open details")).not.toBeInTheDocument();
});

it("shows actionable empty-day shortcuts only when editing is allowed", async () => {
  const user = userEvent.setup();
  const calls: string[] = [];
  const empty = {
    ...agendaProps,
    occurrences: [],
    onCreateTimed: () => calls.push("timed"),
    onCreateAllDay: () => calls.push("allDay"),
  };
  const { rerender } = render(<MonthAgenda {...empty} />);
  expect(screen.getByText("No events.")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /New .*event/ }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/type a time/)).not.toBeInTheDocument();

  rerender(<MonthAgenda {...empty} canCreate />);
  expect(screen.getByText("Or type a time, like 1130.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "New event" }));
  await user.click(screen.getByRole("button", { name: "New all-day event" }));
  expect(calls).toEqual(["timed", "allDay"]);
});
