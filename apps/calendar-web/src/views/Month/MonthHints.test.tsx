import { expect, it } from "bun:test";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type GridEvent } from "@web/common/types/web.event.types";
import { getPartsPlainText } from "@web/shortcuts/tips/shortcut-tips.data";
import { MonthAgenda } from "@web/views/Month/MonthAgenda";
import { MonthDateHints } from "@web/views/Month/MonthDateHints";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";
import { MONTH_MOVE_A_DAY_HINT_PARTS } from "@web/views/Month/month-status-hints";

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

it("keeps a click route to Adjust dates for a focused all-day event", async () => {
  const user = userEvent.setup();
  let adjusted = 0;
  render(
    <MonthAgenda
      {...agendaProps}
      onAdjustDates={() => {
        adjusted += 1;
        return true;
      }}
    />,
  );
  const adjust = screen.getByRole("button", { name: /^Adjust dates/ });
  expect(adjust).toHaveAttribute("aria-keyshortcuts", "Shift+Enter");
  expect(adjust).toHaveTextContent("⇧ Enter");
  await user.click(adjust);
  expect(adjusted).toBe(1);
});

it("keeps focused-event hints out of the agenda so they only show at the sidebar's bottom", async () => {
  const user = userEvent.setup();
  render(<MonthAgenda {...agendaProps} />);
  expect(screen.queryByText(/open details/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/move a day/i)).not.toBeInTheDocument();
  await user.tab();
  expect(
    screen.getByRole("button", { name: /Briefing.*event number 1/i }),
  ).toHaveFocus();
});

it("keeps the focused-event status line to one hint", () => {
  const text = getPartsPlainText(MONTH_MOVE_A_DAY_HINT_PARTS);
  expect(text).toContain("move a day");
  expect(text).not.toContain("open details");
  expect(text).not.toContain("adjust dates");
});

it("shows the header hints as keycaps like every other shortcut hint", () => {
  render(<MonthDateHints canCreate />);
  for (const key of ["Enter", "1130", "Shift"]) {
    expect(screen.getByText(key).closest(".c-keycap")).not.toBeNull();
  }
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
  await user.click(screen.getByRole("button", { name: "New event" }));
  await user.click(screen.getByRole("button", { name: "New all-day event" }));
  expect(calls).toEqual(["timed", "allDay"]);
});
