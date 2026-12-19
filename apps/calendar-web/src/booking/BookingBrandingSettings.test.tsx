import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookingApi } from "@web/api/booking.api";
import { BookingBrandingSettings } from "@web/booking/BookingBrandingSettings";
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

const LOGO = "data:image/png;base64,iVBORw0KGgo=";

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BookingBrandingSettings />
    </QueryClientProvider>,
  );
}

describe("BookingBrandingSettings", () => {
  afterEach(() => {
    mock.restore();
  });

  it("saves a picked accent color", async () => {
    spyOn(BookingApi, "getBranding").mockResolvedValue({
      accentColor: null,
      logo: null,
    });
    const putBranding = spyOn(BookingApi, "putBranding").mockImplementation(
      async (input) => input,
    );
    renderSettings();

    const picker = await screen.findByLabelText(
      "Accent color (Compass default)",
    );
    fireEvent.change(picker, { target: { value: "#16a34a" } });

    await waitFor(() =>
      expect(putBranding).toHaveBeenCalledWith({
        accentColor: "#16a34a",
        logo: null,
      }),
    );
    expect(
      await screen.findByRole("button", { name: "Use Compass colors" }),
    ).toBeInTheDocument();
  });

  it("removes a saved logo and keeps the color", async () => {
    const user = userEvent.setup();
    spyOn(BookingApi, "getBranding").mockResolvedValue({
      accentColor: "#1d4ed8",
      logo: LOGO,
    });
    const putBranding = spyOn(BookingApi, "putBranding").mockImplementation(
      async (input) => input,
    );
    renderSettings();

    expect(
      await screen.findByRole("img", { name: "Your logo" }),
    ).toHaveAttribute("src", LOGO);
    await user.click(screen.getByRole("button", { name: "Remove logo" }));

    await waitFor(() =>
      expect(putBranding).toHaveBeenCalledWith({
        accentColor: "#1d4ed8",
        logo: null,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("img", { name: "Your logo" })).toBeNull(),
    );
    expect(
      screen.getByRole("button", { name: "Upload logo or photo" }),
    ).toBeInTheDocument();
  });
});
