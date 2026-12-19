import { prefetchPublicBookingRoute } from "@booking-web/booking/public-booking-route-prefetch";
import { releasePublicBookingPageHeadingFocus } from "@booking-web/booking/use-booking-heading-focus";
import { routeTree } from "@booking-web/routers/router.routes";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { Status } from "@core/errors/status.codes";
import { server } from "@web/__tests__/__mocks__/server/mock.server";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { ENV_WEB } from "@web/common/constants/env.constants";
import { afterEach, describe, expect, it } from "bun:test";

const PAGE_URL = `${ENV_WEB.API_BASEURL}/booking/pages/tylerdane`;

/** Every page-meta and slots request the API saw, by full URL. */
function recordBookingRequests() {
  const requests: string[] = [];
  server.use(
    http.get(PAGE_URL, ({ request }) => {
      requests.push(request.url);
      return HttpResponse.json(
        {
          hostDisplayName: "Tyler Dane",
          durationMinutes: 30,
          timeZone: "America/Chicago",
          enabled: true,
          maxHorizonDays: 60,
        },
        { status: Status.OK },
      );
    }),
    http.get(`${PAGE_URL}/slots`, ({ request }) => {
      requests.push(request.url);
      return HttpResponse.json(
        { bookable: true, slots: [] },
        { status: Status.OK },
      );
    }),
  );
  return requests;
}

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

const location = (path: string) => {
  const url = new URL(path, "https://www.compasscalendar.com");
  return { pathname: url.pathname, search: url.search };
};

afterEach(() => {
  globalThis.__compassBookingPrefetch?.clear();
  releasePublicBookingPageHeadingFocus();
});

describe("prefetchPublicBookingRoute", () => {
  it("starts page meta and the first month of times for a host page", async () => {
    const requests = recordBookingRequests();

    prefetchPublicBookingRoute(location("/meet/tylerdane?tz=America/Chicago"));

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[0]).toBe(PAGE_URL);
    const slots = new URL(requests[1] ?? "");
    expect(slots.pathname.endsWith("/booking/pages/tylerdane/slots")).toBe(
      true,
    );
    expect(slots.searchParams.get("timeZone")).toBe("America/Chicago");
  });

  it("hands its responses to the page, which asks the API for nothing twice", async () => {
    const requests = recordBookingRequests();
    const path = "/meet/tylerdane?tz=America/Chicago";

    prefetchPublicBookingRoute(location(path));
    renderBookingRoute(path);

    expect(
      await screen.findByRole("heading", { name: "Meet with Tyler Dane" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("No open times this month.")).toBeVisible();
    expect(requests.filter((url) => url === PAGE_URL)).toHaveLength(1);
    expect(new Set(requests).size).toBe(requests.length);
  });

  it("asks for the meeting type the link names", async () => {
    const requests = recordBookingRequests();

    prefetchPublicBookingRoute(location("/meet/tylerdane?type=intro"));

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(new URL(requests[1] ?? "").searchParams.get("meetingTypeId")).toBe(
      "intro",
    );
  });

  it("leaves the landing, cancel, reschedule, and confirmation pages alone", async () => {
    const requests = recordBookingRequests();

    for (const path of [
      "/meet",
      "/meet/",
      "/meet/cancel/000000000000000000000099",
      "/meet/reschedule/000000000000000000000099",
      "/meet/confirmed/000000000000000000000099",
    ]) {
      prefetchPublicBookingRoute(location(path));
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toHaveLength(0);
    expect(globalThis.__compassBookingPrefetch?.size ?? 0).toBe(0);
  });
});
