import { expect, it } from "bun:test";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { type GridEvent } from "@web/common/types/web.event.types";
import { MonthAgenda } from "@web/views/Month/MonthAgenda";

it("uses a background highlight for focused agenda rows instead of a focus ring", () => {
  render(
    <MonthAgenda
      agendaRef={null}
      date="2026-12-17"
      focusedId="one"
      occurrences={[
        {
          id: "one",
          event: { title: "Devotion", isBusy: false } as GridEvent,
          startMinute: 405,
          endMinute: 435,
          continuesBefore: false,
          continuesAfter: false,
        },
      ]}
      onFocus={() => {}}
      onOpen={() => {}}
      showLabels={false}
    />,
  );
  const row = screen.getByRole("button", { name: /Devotion/i });
  expect(row.className).toContain("focus-visible:bg-text/15");
  expect(row.className).toContain("aria-current:bg-text/15");
  expect(row.className).not.toContain("c-focus-ring");
});

it("renders previous and next day controls when handlers are provided", () => {
  render(
    <MonthAgenda
      agendaRef={null}
      date="2026-12-17"
      focusedId={null}
      occurrences={[]}
      onFocus={() => {}}
      onOpen={() => {}}
      onNextDay={() => {}}
      onPreviousDay={() => {}}
      showLabels={false}
    />,
  );
  expect(
    screen.getByRole("button", { name: "Previous day" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next day" })).toBeInTheDocument();
});

it("redacts busy titles and distinguishes continuing events from midnight starts", () => {
  render(
    <MonthAgenda
      agendaRef={null}
      date="2026-08-01"
      focusedId={null}
      occurrences={[
        {
          id: "busy",
          event: { isBusy: true, title: "Private meeting" } as GridEvent,
          startMinute: 0,
          endMinute: 60,
          continuesBefore: true,
          continuesAfter: false,
        },
      ]}
      onFocus={() => {}}
      onOpen={() => {}}
      showLabels={false}
    />,
  );
  expect(
    screen.getByRole("button", { name: /Continues from yesterday.*Busy/i }),
  ).toBeInTheDocument();
  expect(screen.queryByText("Private meeting")).not.toBeInTheDocument();
  expect(screen.queryByText("12:00am")).not.toBeInTheDocument();
});
