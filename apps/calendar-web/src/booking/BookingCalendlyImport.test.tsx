import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { type AdminPutBookingPageInput } from "@core/types/booking.contracts";
import { BookingApi } from "@web/api/booking.api";
import * as posthogTrack from "@web/auth/posthog/track";
import { BookingCalendlyImport } from "@web/booking/BookingCalendlyImport";
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

function Harness({ allowToken = true }: { allowToken?: boolean }) {
  const [form, setForm] = useState<Partial<AdminPutBookingPageInput>>({
    durationMinutes: 30,
  });
  return (
    <>
      <BookingCalendlyImport
        allowToken={allowToken}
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
      screen.getByLabelText("Your Calendly link"),
      "  my-token  ",
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(importCalendly).toHaveBeenCalledWith("my-token");
    expect(
      await screen.findByRole("heading", {
        name: "Review your Calendly import",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Form").textContent).not.toContain(
      "Intro call",
    );
    expect(
      await screen.findByText(
        "Imported 1 meeting type and weekly hours from Calendly. Check them below, then save.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Your Calendly link"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/date-specific hours and days off don’t carry over/i),
    ).toHaveTextContent("Add days off in Time off");
    expect(
      screen.getByText(/Imported types are free until you set their prices/i),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Use imported draft" }),
    );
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
      source: "token",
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
    await user.type(screen.getByLabelText("Your Calendly link"), "bad");
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not import from Calendly. Try again.",
    );
    expect(screen.getByLabelText("Your Calendly link")).toHaveValue("bad");
    expect(track).toHaveBeenCalledWith("calendly_import_failed", {
      source: "token",
      status: 0,
    });
  });

  it("asks for a link before calling Calendly", async () => {
    const user = userEvent.setup();
    const importCalendly = spyOn(BookingApi, "importCalendly");
    render(<Harness />);

    await user.click(
      screen.getByRole("button", { name: "Import from Calendly" }),
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Paste your Calendly link first.",
    );
    expect(importCalendly).not.toHaveBeenCalled();
  });

  it("imports meeting types from a public Calendly link", async () => {
    const user = userEvent.setup();
    const track = spyOn(posthogTrack, "track").mockImplementation(() => {});
    const importToken = spyOn(BookingApi, "importCalendly");
    const importLink = spyOn(
      BookingApi,
      "importCalendlyLink",
    ).mockResolvedValue({
      meetingTypes: [
        {
          label: "Intro call",
          durationMinutes: 30,
          calendlyDurationMinutes: 30,
        },
      ],
      skippedEventTypes: [],
      weeklyAvailability: [],
      timeZone: null,
      meetingBufferMinutes: 0,
      meetingLocation: null,
      guestQuestion: null,
    });
    render(<Harness allowToken={false} />);

    await user.click(
      screen.getByRole("button", { name: "Import from Calendly" }),
    );
    await user.type(
      screen.getByLabelText("Your Calendly link"),
      "calendly.com/jane",
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(importLink).toHaveBeenCalledWith("calendly.com/jane");
    expect(importToken).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        "Imported 1 meeting type from Calendly. Check them below, then save.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/date-specific hours/i)).toBeVisible();
    expect(screen.getByLabelText("Form").textContent).not.toContain(
      "Intro call",
    );
    await user.click(
      screen.getByRole("button", { name: "Use imported draft" }),
    );
    expect(screen.getByLabelText("Form").textContent).toContain("Intro call");
    expect(track).toHaveBeenCalledWith("calendly_import_completed", {
      source: "link",
      meeting_types: 1,
      has_hours: false,
    });
  });

  it("asks a guest for a link when they paste something else", async () => {
    const user = userEvent.setup();
    const importToken = spyOn(BookingApi, "importCalendly");
    render(<Harness allowToken={false} />);

    await user.click(
      screen.getByRole("button", { name: "Import from Calendly" }),
    );
    expect(screen.queryByText(/access token/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Your Calendly link"), "abc123");
    await user.click(screen.getByRole("button", { name: "Import" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Paste your Calendly page link, like calendly.com/yourname.",
    );
    expect(importToken).not.toHaveBeenCalled();
  });
});
