import "@testing-library/jest-dom";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithStore } from "@web/__tests__/render-with-store";
import { AvailabilityPanel } from "@web/availability/AvailabilityPanel";
import {
  availabilityActions,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { setPinnedTimeZone } from "@web/timezone/effective-timezone.store";
import { beforeEach, describe, expect, it, mock } from "bun:test";

const MONDAY_10_TO_1130_CST = {
  start: "2027-01-04T16:00:00.000Z",
  end: "2027-01-04T17:30:00.000Z",
};
const TUESDAY_2_TO_4_CST = {
  start: "2027-01-05T20:00:00.000Z",
  end: "2027-01-05T22:00:00.000Z",
};

describe("AvailabilityPanel", () => {
  const mockWriteText = mock((_text: string) => Promise.resolve());

  beforeEach(() => {
    mockWriteText.mockClear();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: mockWriteText },
    });
    setPinnedTimeZone("America/Chicago");
    availabilityActions.start();
  });

  it("asks for times before any are picked", () => {
    renderWithStore(<AvailabilityPanel />);
    expect(screen.getByText("No times picked yet.")).toBeInTheDocument();
    // Signed out: no Meetings page, so the copy has no link yet.
    expect(
      screen.getByRole("button", { name: "Set up Meetings" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy message/ })).toBeDisabled();
  });

  it("previews and copies the message, then leaves picking", async () => {
    availabilityActions.add(TUESDAY_2_TO_4_CST);
    availabilityActions.add(MONDAY_10_TO_1130_CST);
    renderWithStore(<AvailabilityPanel />);

    const expected = [
      "Here are a few times that work for me (CST):",
      "",
      "Mon, Jan 4: 10:00 to 11:30 AM",
      "Tue, Jan 5: 2:00 to 4:00 PM",
    ].join("\n");
    expect(screen.getByText(/Here are a few times/).textContent).toBe(expected);

    // fireEvent, not user-event: user-event swaps in its own clipboard.
    fireEvent.click(screen.getByRole("button", { name: /Copy message/ }));

    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expected));
    await waitFor(() =>
      expect(useAvailabilityStore.getState()).toMatchObject({
        isPicking: false,
        windows: [],
        isCopying: false,
      }),
    );
  });

  it("starts fresh on reopen and brings the last times back", async () => {
    availabilityActions.add(MONDAY_10_TO_1130_CST);
    availabilityActions.stop();
    availabilityActions.start();
    renderWithStore(<AvailabilityPanel />);

    expect(screen.getByText("No times picked yet.")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Bring back your last time/ }),
    );

    await waitFor(() =>
      expect(useAvailabilityStore.getState().windows).toEqual([
        MONDAY_10_TO_1130_CST,
      ]),
    );
  });

  it("removes a picked time", async () => {
    const user = userEvent.setup({ delay: null });
    availabilityActions.add(MONDAY_10_TO_1130_CST);
    renderWithStore(<AvailabilityPanel />);

    await user.click(
      screen.getByRole("button", { name: /^Remove Mon, Jan 4/ }),
    );

    expect(useAvailabilityStore.getState().windows).toEqual([]);
  });

  it("keeps the picks when the copy fails", async () => {
    mockWriteText.mockImplementationOnce(() => Promise.reject(new Error("no")));
    availabilityActions.add(MONDAY_10_TO_1130_CST);
    renderWithStore(<AvailabilityPanel />);

    fireEvent.click(screen.getByRole("button", { name: /Copy message/ }));

    await waitFor(() => expect(mockWriteText).toHaveBeenCalled());
    expect(useAvailabilityStore.getState().windows).toHaveLength(1);
    expect(useAvailabilityStore.getState().isPicking).toBe(true);
  });
});
