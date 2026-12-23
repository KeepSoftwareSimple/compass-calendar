import { expect, it, mock } from "bun:test";
import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type GridEvent } from "@web/common/types/web.event.types";
import { MonthGrid } from "@web/views/Month/MonthGrid";

const selectedDate = "2026-08-01";
const window = {
  monthKey: "2026-08",
  weeks: [
    [
      "2026-07-26",
      "2026-07-27",
      "2026-07-28",
      "2026-07-29",
      "2026-07-30",
      "2026-07-31",
      selectedDate,
    ],
  ],
};
const item = (id: string, isBusy = false) => ({
  id,
  event: {
    isAllDay: false,
    isBusy,
    title: "Internal meeting title",
  } as GridEvent,
  startMinute: 540,
  endMinute: 600,
  continuesBefore: false,
  continuesAfter: false,
});
const basicProps = {
  window,
  selectedDate,
  today: selectedDate,
  onOpenDate: () => {},
  onOpenEvent: () => {},
  onSelectDate: () => {},
};

it("fits narrow viewports without a fixed minimum grid width", () => {
  render(<MonthGrid {...basicProps} occurrences={new Map()} />);
  const calendar = screen.getByRole("grid", { name: "August 2026 calendar" });
  expect(calendar.className).not.toContain("min-w-[420px]");
  expect(calendar.className).toContain("min-w-0");
});

it("exposes the selected date as the only tab stop and opens crowded days", async () => {
  const user = userEvent.setup();
  const openDate = mock();
  render(
    <MonthGrid
      {...basicProps}
      dayJump
      occurrences={new Map([[selectedDate, [item("one"), item("two")]]])}
      onOpenDate={openDate}
    />,
  );
  const calendar = screen.getByRole("grid", { name: "August 2026 calendar" });
  expect(within(calendar).getAllByRole("columnheader")).toHaveLength(7);
  const selected = within(calendar).getByRole("gridcell", {
    name: /^Saturday, August 1, 2026, 2 events/,
    selected: true,
  });
  expect(selected).toHaveAttribute("aria-current", "date");
  // f restyles the existing date label as a keycap instead of adding one.
  expect(within(selected).getByText("1")).toHaveClass("c-keycap");
  expect(within(selected).queryByText("01")).not.toBeInTheDocument();
  await user.tab();
  expect(selected).toHaveFocus();
  await user.click(
    within(selected).getByRole("button", { name: /show \+2 more/i }),
  );
  expect(openDate.mock.calls).toEqual([[selectedDate]]);
});

it("hides timed labels on narrow widths so event titles stay readable", () => {
  render(
    <MonthGrid
      {...basicProps}
      occurrences={new Map([[selectedDate, [item("one")]]])}
    />,
  );
  const cell = screen.getByRole("gridcell", {
    name: /Saturday, August 1, 2026, 1 event/,
  });
  expect(within(cell).getByText("Internal meeting title")).toBeInTheDocument();
  const time = within(cell).getByText(/^9 AM/);
  expect(time.className).toContain("hidden");
  expect(time.className).toContain("sm:inline");
});

it("redacts busy titles and routes visible event clicks with the date", async () => {
  const user = userEvent.setup();
  const openEvent = mock();
  const busy = item("busy", true);
  render(
    <MonthGrid
      {...basicProps}
      occurrences={new Map([[selectedDate, [busy]]])}
      onOpenEvent={openEvent}
    />,
  );
  const button = screen.getByRole("button", { name: /9 AM\s*Busy/ });
  expect(screen.queryByText("Internal meeting title")).not.toBeInTheDocument();
  await user.click(button);
  expect(openEvent.mock.calls).toEqual([[selectedDate, busy]]);
});

it("opens an empty day when clicking the cell background", async () => {
  const user = userEvent.setup();
  const onOpenDate = mock();
  render(
    <MonthGrid
      {...basicProps}
      occurrences={new Map()}
      onOpenDate={onOpenDate}
    />,
  );
  const cell = screen.getByRole("gridcell", {
    name: /Friday, July 31, 2026, 0 events/,
  });
  await user.click(cell);
  expect(onOpenDate.mock.calls).toEqual([["2026-07-31"]]);
});

it("opens a busy day when clicking blank space beside its events", async () => {
  const user = userEvent.setup();
  const onOpenDate = mock();
  const onOpenEvent = mock();
  render(
    <MonthGrid
      {...basicProps}
      occurrences={new Map([["2026-07-31", [item("one")]]])}
      onOpenDate={onOpenDate}
      onOpenEvent={onOpenEvent}
    />,
  );
  const cell = screen.getByRole("gridcell", {
    name: /Friday, July 31, 2026, 1 event/,
  });
  await user.click(cell);
  expect(onOpenDate.mock.calls).toEqual([["2026-07-31"]]);
  expect(onOpenEvent).not.toHaveBeenCalled();
});

it("opens an empty day by clicking its date without adding tab stops", async () => {
  const user = userEvent.setup();
  const onOpenDate = mock();
  render(
    <MonthGrid
      {...basicProps}
      occurrences={new Map()}
      onOpenDate={onOpenDate}
    />,
  );
  const button = screen.getByRole("button", {
    name: /open agenda for Friday, July 31/,
  });
  expect(button).toHaveAttribute("tabindex", "-1");
  await user.click(button);
  expect(onOpenDate.mock.calls).toEqual([["2026-07-31"]]);
});

it("uses the date label to extend an active range instead of opening the agenda", async () => {
  const user = userEvent.setup();
  const onSelectDate = mock();
  const onOpenDate = mock();
  render(
    <MonthGrid
      {...basicProps}
      occurrences={new Map()}
      allDayRange={{ start: selectedDate, last: selectedDate }}
      onSelectDate={onSelectDate}
      onOpenDate={onOpenDate}
    />,
  );
  await user.click(screen.getByRole("button", { name: /^31$/ }));
  expect(onSelectDate.mock.calls).toEqual([["2026-07-31"]]);
  expect(onOpenDate).not.toHaveBeenCalled();
});

it("highlights every day of a multi-day event while one day is hovered", async () => {
  const user = userEvent.setup();
  const trip = (continuesBefore: boolean, continuesAfter: boolean) => ({
    id: "trip",
    event: { isAllDay: true, isBusy: false, title: "MPLS" } as GridEvent,
    startMinute: 0,
    endMinute: 1440,
    continuesBefore,
    continuesAfter,
  });
  render(
    <MonthGrid
      {...basicProps}
      occurrences={
        new Map([
          ["2026-07-27", [trip(false, true)]],
          ["2026-07-28", [trip(true, true)]],
          ["2026-07-29", [trip(true, false)]],
          ["2026-07-30", [item("other")]],
        ])
      }
    />,
  );
  const segments = screen.getAllByRole("button", { name: /^All-day:\s*MPLS/ });
  expect(segments).toHaveLength(3);
  const other = screen.getByRole("button", { name: /Internal meeting title/ });

  await user.hover(segments[1]);
  for (const segment of segments) {
    expect(segment).toHaveAttribute("data-month-linked-hover");
  }
  expect(other).not.toHaveAttribute("data-month-linked-hover");

  await user.unhover(segments[1]);
  for (const segment of segments) {
    expect(segment).not.toHaveAttribute("data-month-linked-hover");
  }
});

it("draws an unsaved draft across its days and names it as a draft", () => {
  const draft = (date: string) => ({
    id: "draft",
    event: { isAllDay: true, title: "Offsite" } as GridEvent,
    startMinute: 0,
    endMinute: 1440,
    continuesBefore: date !== "2026-07-28",
    continuesAfter: date !== "2026-07-30",
  });
  render(
    <MonthGrid
      {...basicProps}
      draftId="draft"
      occurrences={
        new Map(
          ["2026-07-28", "2026-07-29", "2026-07-30"].map((date) => [
            date,
            [draft(date)],
          ]),
        )
      }
    />,
  );
  const pieces = screen.getAllByRole("button", { name: /draft, not saved/ });
  expect(pieces).toHaveLength(3);
  for (const piece of pieces) {
    expect(piece.style.boxShadow).toContain("var(--text)");
  }
  expect(screen.queryByText("Draft")).not.toBeInTheDocument();
});
