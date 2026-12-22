import { PublicBookingLayout } from "@booking-web/booking/PublicBookingLayout";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "bun:test";

describe("PublicBookingLayout", () => {
  it("keeps the public booking page inside the viewport and scrolls main", () => {
    render(
      <PublicBookingLayout>
        <p>Booking content</p>
      </PublicBookingLayout>,
    );

    const main = screen.getByRole("main");
    expect(main).toHaveTextContent("Booking content");
    expect(main.parentElement).toHaveAttribute("data-document-scroll");
    expect(main.parentElement?.className).toContain("h-dvh");
    expect(main.parentElement?.className).toContain("overflow-hidden");
    expect(main.className).toContain("overflow-y-auto");
    expect(main.className).toContain("max-w-lg");
  });

  it("widens the two-pane picker page", () => {
    render(
      <PublicBookingLayout wide>
        <p>Picker</p>
      </PublicBookingLayout>,
    );

    expect(screen.getByRole("main").className).toContain("max-w-3xl");
  });

  it("links back to Compass from the footer", () => {
    render(
      <PublicBookingLayout>
        <p>Booking content</p>
      </PublicBookingLayout>,
    );

    const footer = screen.getByRole("contentinfo");
    expect(footer).not.toHaveTextContent("the keyboard calendar");
    expect(
      within(footer).getByRole("link", {
        name: "Make your own free booking page",
      }),
    ).toHaveAttribute(
      "href",
      "/meet?utm_source=compass_meet&utm_medium=booking_page&utm_campaign=booked_with&utm_content=other",
    );
    expect(footer).toHaveTextContent("Made with Compass Meetings.");
  });

  it("drops the guest footer when a paid host removed the Compass line", () => {
    render(
      <PublicBookingLayout showAttribution={false}>
        <p>Booking content</p>
      </PublicBookingLayout>,
    );

    expect(screen.queryByRole("contentinfo")).toBeNull();
  });

  it("keeps the owner's link home when the Compass line is off", () => {
    render(
      <PublicBookingLayout isOwner showAttribution={false}>
        <p>Booking content</p>
      </PublicBookingLayout>,
    );

    expect(
      screen.getByRole("link", { name: "Back to your calendar" }),
    ).toHaveAttribute("href", "/");
  });

  it("links the page owner back to their calendar instead of setup", () => {
    render(
      <PublicBookingLayout isOwner>
        <p>Booking content</p>
      </PublicBookingLayout>,
    );

    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByRole("link", { name: "Back to your calendar" }),
    ).toHaveAttribute("href", "/");
    expect(
      within(footer).queryByRole("link", {
        name: "Make your own free booking page",
      }),
    ).toBeNull();
  });
  it("shows the host's logo and color when they set them", () => {
    render(
      <PublicBookingLayout
        branding={{
          accentColor: "#1d4ed8",
          logo: "data:image/png;base64,iVBORw0KGgo=",
        }}
      >
        <h1>Meet with Ada</h1>
      </PublicBookingLayout>,
    );

    const main = screen.getByRole("main");
    expect(within(main).getByRole("img", { hidden: true })).toHaveAttribute(
      "src",
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(main.parentElement?.style.getPropertyValue("--accent")).toBe(
      "#1d4ed8",
    );
    expect(main.parentElement?.style.getPropertyValue("--on-accent")).toBe(
      "#ffffff",
    );
  });

  it("keeps the Compass look without branding", () => {
    render(
      <PublicBookingLayout>
        <p>Booking content</p>
      </PublicBookingLayout>,
    );

    const main = screen.getByRole("main");
    expect(within(main).queryByRole("img", { hidden: true })).toBeNull();
    expect(main.parentElement?.style.getPropertyValue("--accent")).toBe("");
  });
});
