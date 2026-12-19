import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ZoomApi } from "@web/api/zoom.api";
import { BookingZoomField } from "@web/booking/BookingZoomField";
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

const renderField = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <BookingZoomField />
    </QueryClientProvider>,
  );

describe("BookingZoomField", () => {
  afterEach(() => {
    mock.restore();
  });

  it("stays hidden until the deployment offers Zoom", async () => {
    const getStatus = spyOn(ZoomApi, "getStatus").mockResolvedValue({
      available: false,
      connected: false,
      email: null,
    });
    renderField();
    await Promise.resolve();
    expect(getStatus).toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Connect Zoom" }),
    ).not.toBeInTheDocument();
  });

  it("offers to connect when Zoom is available", async () => {
    spyOn(ZoomApi, "getStatus").mockResolvedValue({
      available: true,
      connected: false,
      email: null,
    });
    renderField();
    expect(
      await screen.findByRole("button", { name: "Connect Zoom" }),
    ).toBeInTheDocument();
  });

  it("disconnects a connected account", async () => {
    const getStatus = spyOn(ZoomApi, "getStatus").mockResolvedValue({
      available: true,
      connected: true,
      email: "host@example.com",
    });
    const disconnect = spyOn(ZoomApi, "disconnect").mockResolvedValue();
    renderField();
    expect(
      await screen.findByText(/Connected as host@example.com/),
    ).toBeInTheDocument();

    getStatus.mockResolvedValue({
      available: true,
      connected: false,
      email: null,
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Disconnect Zoom" }),
    );

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole("button", { name: "Connect Zoom" }),
    ).toBeInTheDocument();
  });
});
