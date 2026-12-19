import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { type AdminPutBookingPageInput } from "@core/types/booking.contracts";
import { BookingApi } from "@web/api/booking.api";
import * as posthogTrack from "@web/auth/posthog/track";
import { BookingCalendlyImport } from "@web/booking/BookingCalendlyImport";
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

function Harness() {
  const [form, setForm] = useState<Partial<AdminPutBookingPageInput>>({
    durationMinutes: 30,
  });
  return (
    <>
      <BookingCalendlyImport
        form={{
          durationMinutes: form.durationMinutes ?? 30,
          meetingTypes: form.meetingTypes,
        }}
        onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
      />
      <output aria-label="Form">{JSON.stringify(form)}</output>
    </>
  );
}

describe("BookingCalendlyImport", () => {
  afterEach(() => {
    mock.restore();
  });

  it("imports with the token, fills the form, and clears the token", async () => {
    const user = userEvent.setup();
    const track = spyOn(posthogTrack, "track").mockImplementation(() => {});
    const importCalendly = spyOn(
      BookingApi,
      "importCalendly",
    ).mockResolvedValue({
      meetingTypes: [
        {
          label: "Intro call",
          durationMinutes: 15,
          calendlyDurationMinutes: 15,
        },
      ],
      skippedEventTypes: [],
      weeklyAvailability: [{ weekday: 2, start: "10:00", end: "14:00" }],
      timeZone: null,
      meetingBufferMinutes: 0,
      meetingLocation: null,
      guestQuestion: null,
    });
    render(<Harness />);

    await user.click(
      screen.getByRole("button", { name: "Import from Calendly" }),
    );
    await user.type(
      screen.getByLabelText("Calendly personal access token"),
      "  my-token  ",
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(importCalendly).toHaveBeenCalledWith("my-token");
    expect(
      await screen.findByText(
        "Imported 1 meeting type and weekly hours from Calendly. Check them below, then save.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Calendly personal access token"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/date-specific hours and days off don’t carry over/i),
    ).toHaveTextContent("Add days off in Time off");
    expect(
      screen.getByRole("heading", {
        name: "Before you replace a Calendly link",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/private browser window/i)).toHaveTextContent(
      /day off has no times/i,
    );
    expect(screen.getByText(/cancel the test/i)).toHaveTextContent(
      /keep calendly for existing appointments/i,
    );
    expect(screen.getByLabelText("Form").textContent).toContain("Intro call");
    expect(track).toHaveBeenCalledWith("calendly_import_completed", {
      meeting_types: 1,
      has_hours: true,
    });
  });

  it("shows the server's message when Calendly rejects the token", async () => {
    const user = userEvent.setup();
    const track = spyOn(posthogTrack, "track").mockImplementation(() => {});
    spyOn(BookingApi, "importCalendly").mockRejectedValue(new Error("nope"));
    render(<Harness />);

    await user.click(
      screen.getByRole("button", { name: "Import from Calendly" }),
    );
    await user.type(
      screen.getByLabelText("Calendly personal access token"),
      "bad",
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not import from Calendly. Try again.",
    );
    expect(screen.getByLabelText("Calendly personal access token")).toHaveValue(
      "bad",
    );
    expect(track).toHaveBeenCalledWith("calendly_import_failed", {
      status: 0,
    });
  });

  it("asks for a token before calling Calendly", async () => {
    const user = userEvent.setup();
    const importCalendly = spyOn(BookingApi, "importCalendly");
    render(<Harness />);

    await user.click(
      screen.getByRole("button", { name: "Import from Calendly" }),
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Paste your Calendly token first.",
    );
    expect(importCalendly).not.toHaveBeenCalled();
  });
});
