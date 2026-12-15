import { expect, it } from "bun:test";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { type GridEvent } from "@web/common/types/web.event.types";
import { MonthAgenda } from "@web/views/Month/MonthAgenda";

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
          hidden: false,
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
