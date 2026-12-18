import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { type BookingTimeOff } from "@core/types/booking.contracts";
import { BookingTimeOffField } from "@web/booking/BookingTimeOffField";
import { todayInTimeZone } from "@web/booking/booking-time-off";
import { describe, expect, it } from "bun:test";

function Harness({ initial }: { initial: BookingTimeOff }) {
  const [value, setValue] = useState<BookingTimeOff>(initial);
  return (
    <>
      <BookingTimeOffField onChange={setValue} timeZone="UTC" value={value} />
      <output aria-label="Saved time off">{JSON.stringify(value)}</output>
    </>
  );
}

describe("BookingTimeOffField", () => {
  it("adds a day off starting today and removes it", async () => {
    const user = userEvent.setup();
    const today = todayInTimeZone("UTC");
    render(<Harness initial={[]} />);

    await user.click(screen.getByRole("button", { name: "Add time off" }));

    expect(screen.getByLabelText("Time off 1 first day")).toHaveValue(today);
    expect(screen.getByLabelText("Time off 1 last day")).toHaveValue(today);
    expect(screen.getByLabelText("Saved time off")).toHaveTextContent(
      JSON.stringify([{ start: today, end: today }]),
    );

    await user.click(screen.getByRole("button", { name: "Remove time off 1" }));

    expect(screen.queryByLabelText("Time off 1 first day")).toBeNull();
    expect(screen.getByLabelText("Saved time off")).toHaveTextContent("[]");
  });

  it("shows saved ranges", () => {
    render(<Harness initial={[{ start: "2099-03-01", end: "2099-03-05" }]} />);

    expect(screen.getByLabelText("Time off 1 first day")).toHaveValue(
      "2099-03-01",
    );
    expect(screen.getByLabelText("Time off 1 last day")).toHaveValue(
      "2099-03-05",
    );
  });
});
