import {
  MEET_FAQS,
  MEET_LANDING_CTA_LABEL,
  MEET_LANDING_DOCUMENT_TITLE,
  MEET_LANDING_HEADLINE,
} from "@booking-web/landing/meet-landing.copy";
import { routeTree } from "@booking-web/routers/router.routes";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { describe, expect, it } from "bun:test";

function renderBookingRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultPendingMs: 0,
  });
  const { wrapper } = createStoreWrapper();
  return render(
    <HotkeysProvider>
      <RouterProvider router={router} />
    </HotkeysProvider>,
    { wrapper },
  );
}

describe("MeetLandingPage", () => {
  it("renders the landing page on bare /meet with one page shell", async () => {
    const { rerender } = renderBookingRoute("/meet");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: MEET_LANDING_HEADLINE,
      }),
    ).toBeInTheDocument();
    expect(document.title).toBe(`${MEET_LANDING_DOCUMENT_TITLE} - Compass`);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    for (const faq of MEET_FAQS) {
      expect(screen.getByText(faq.question)).toBeInTheDocument();
    }
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Your booking page stays up" }),
    ).toBeInTheDocument();
    expect(
      document.querySelector(".site[data-document-scroll]"),
    ).not.toBeNull();
    expect(document.querySelector(".meet-landing-shell")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Try a guest demo" }),
    ).toHaveAttribute("href", "#booking-example");
    expect(document.getElementById("booking-example")).not.toBeNull();
    expect(
      screen.getByRole("link", { name: "Switch from Calendly" }),
    ).toHaveAttribute("href", "#switch-from-calendly");
    expect(document.getElementById("switch-from-calendly")).not.toBeNull();
    expect(
      screen.getByRole("link", { name: "Read the Calendly switch guide" }),
    ).toHaveAttribute("href", "/for/calendly-users");
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "The Calendly alternative",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/For BuJo/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Make your own free booking page" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Set up your link before signing up. No card or trial.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Try paid bookings free for 30 days" }),
    ).toHaveAttribute("href", "#pricing");
    expect(
      screen.getByRole("heading", {
        name: "Try paid bookings free for 30 days",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/without a Compass billing card or automatic charge/)
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/New paid bookings pause when the trial ends/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Compass Calendar, the fast calendar"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Tasks and your/)).not.toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveAccessibleName(
      "Compass Meetings Free and Calendly Free comparison",
    );
    expect(screen.queryByText(/Already use Compass/i)).not.toBeInTheDocument();

    rerender(<div />);
  });

  it("renders the landing page on /meet/ too", async () => {
    renderBookingRoute("/meet/");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: MEET_LANDING_HEADLINE,
      }),
    ).toBeInTheDocument();
  });

  it("shows Compass / Meetings in the masthead path", async () => {
    renderBookingRoute("/meet");
    await screen.findByRole("heading", {
      level: 1,
      name: MEET_LANDING_HEADLINE,
    });

    const masthead = document.querySelector("header.masthead");
    expect(masthead).not.toBeNull();
    expect(masthead).toHaveTextContent("Meetings");
  });

  it("links the setup CTA to guest meeting setup", async () => {
    renderBookingRoute("/meet");
    await screen.findByRole("heading", {
      level: 1,
      name: MEET_LANDING_HEADLINE,
    });

    const ctas = screen.getAllByRole("link", { name: MEET_LANDING_CTA_LABEL });
    expect(ctas.length).toBeGreaterThan(1);
    for (const cta of ctas) {
      expect(cta).toHaveAttribute("href", "/meetings?meetingSetup=1");
    }
  });
  it("preserves campaign tags on product handoffs without forwarding a token", async () => {
    renderBookingRoute(
      "/meet?utm_source=qa&utm_campaign=meet&gclid=dummy&token=ignore",
    );
    await screen.findByRole("heading", {
      level: 1,
      name: MEET_LANDING_HEADLINE,
    });

    const tags = "utm_source=qa&utm_campaign=meet&gclid=dummy";
    for (const cta of screen.getAllByRole("link", {
      name: MEET_LANDING_CTA_LABEL,
    })) {
      expect(cta).toHaveAttribute("href", `/meetings?meetingSetup=1&${tags}`);
    }
    expect(
      screen.getByRole("link", { name: "Read the Calendly switch guide" }),
    ).toHaveAttribute("href", `/for/calendly-users?${tags}`);
  });
});
