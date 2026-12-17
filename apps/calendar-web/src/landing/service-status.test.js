import { within } from "@testing-library/dom";
import { JSDOM } from "jsdom";
import {
  BUJO_LANDING_MASTHEAD,
  CALENDAR_LANDING_MASTHEAD,
  FOR_INDEX_MASTHEAD,
} from "@web/landing/marketing/marketing-masthead.presets";
import { injectMarketingChrome } from "@web/landing/marketing/render-marketing-chrome";
import {
  createStatusReader,
  formatStatusReport,
  renderStatusOverview,
  serviceStatus,
} from "@web/landing/service-status";
import {
  injectServiceStatusDisclosure,
  wrapStatusDotForStatus,
} from "@web/landing/service-status.markup";
import { expect, spyOn, test } from "bun:test";

const MARKETING_CHROME_BY_PAGE = {
  "index.html": {
    masthead: CALENDAR_LANDING_MASTHEAD,
    campaign: "homepage",
  },
  "for.html": { masthead: FOR_INDEX_MASTHEAD, campaign: "for" },
  "bujo.html": { masthead: BUJO_LANDING_MASTHEAD, campaign: "bujo" },
};

// The disclosure the build ships, toolbar dot and all, so a markup change
// that hides `.status-overview-label` from the renderer fails here instead of
// quietly overwriting the dot in production.
async function landingDisclosure(page = "index.html") {
  const chrome = MARKETING_CHROME_BY_PAGE[page];
  let html = await Bun.file(new URL(page, import.meta.url)).text();
  if (chrome) html = injectMarketingChrome(html, chrome);
  html = wrapStatusDotForStatus(html);
  html = injectServiceStatusDisclosure(html, "https://status.example");
  const dom = new JSDOM(html);
  // The same lookup service-status.js makes when the page loads.
  return [dom, dom.window.document.querySelector("details.service-status")];
}

function feed(aggregate_state, ...statuses) {
  return {
    data: { attributes: { aggregate_state } },
    included: statuses.map((status) => ({
      type: "status_page_resource",
      attributes: { public_name: "Meet", status },
    })),
  };
}

test("a reachable calendar cannot hide a broken Meet link", () => {
  expect(
    serviceStatus(feed("operational", "operational", "downtime")).state,
  ).toBe("downtime");
  expect(serviceStatus(feed("degraded", "degraded")).state).toBe("degraded");
  expect(serviceStatus(feed("downtime", "degraded", "downtime")).state).toBe(
    "downtime",
  );
});

test("reports online only for monitored and operational resources", () => {
  expect(serviceStatus(feed("operational", "operational")).state).toBe(
    "operational",
  );
  for (const payload of [
    null,
    {},
    feed("operational"),
    feed("operational", "not_monitored"),
  ]) {
    expect(serviceStatus(payload).state).toBe("unknown");
  }
  expect(serviceStatus(feed("maintenance", "maintenance")).state).toBe(
    "maintenance",
  );
});

test("prints individual service states including missing measurements", () => {
  const snapshot = serviceStatus({
    data: { attributes: { aggregate_state: "degraded" } },
    included: [
      {
        type: "status_page_resource",
        attributes: { public_name: "Calendar", status: "operational" },
      },
      {
        type: "status_page_resource",
        attributes: { public_name: "Meet", status: "degraded" },
      },
      {
        type: "status_page_resource",
        attributes: { public_name: "Sync", status: "not_monitored" },
      },
    ],
  });
  expect(formatStatusReport(snapshot)).toBe(
    "Degraded\nCalendar  online\nMeet      degraded\nSync      unknown",
  );
  expect(formatStatusReport(serviceStatus(null))).toBe(
    "Live status unavailable.",
  );
});

test("shares in-flight readings and rate-limits retries after failure", async () => {
  const clock = spyOn(Date, "now").mockReturnValue(1000);
  let finish;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  try {
    const read = createStatusReader("https://status.example/index.json");
    const first = read();
    const second = read();
    expect(request).toHaveBeenCalledTimes(1);
    finish(Response.json(feed("operational", "operational")));
    expect((await first).state).toBe("operational");
    expect(await second).toBe(await first);
    clock.mockReturnValue(60999);
    expect(await read()).toBe(await first);
    expect(request).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(61000);
    request.mockRejectedValue(new Error("offline"));
    expect((await read()).state).toBe("unknown");
    expect((await read()).services).toEqual([]);
    expect(request).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(121000);
    request.mockResolvedValue(
      Response.json(feed("operational", "operational"), {
        headers: { age: "361" },
      }),
    );
    expect((await read()).state).toBe("unknown");
    clock.mockReturnValue(181000);
    request.mockResolvedValue(
      Response.json(feed("operational", "operational")),
    );
    expect((await read()).state).toBe("operational");
  } finally {
    request.mockRestore();
    clock.mockRestore();
  }
});

test("the toolbar dot opens the status, not the footer", async () => {
  for (const [page, toolbar] of [
    ["index.html", ".menubar"],
    ["bujo.html", ".masthead"],
    ["for.html", ".masthead"],
  ]) {
    const [dom, disclosure] = await landingDisclosure(page);
    try {
      const { document } = dom.window;
      expect(disclosure.closest(toolbar)).toBeTruthy();
      expect(disclosure.querySelector("summary .status-dot")).toBeTruthy();
      expect(document.querySelector(".site-footer details")).toBeNull();
      expect(document.querySelector(".site-pirate")).toBeNull();
      const brand = document.querySelector(".compass-product-menu__trigger");
      if (brand) expect(brand.closest("details")).toBeNull();
    } finally {
      dom.window.close();
    }
  }
});

test("the panel updates its heading and readings while the dot trigger stays intact", async () => {
  const [dom, disclosure] = await landingDisclosure();
  try {
    const ui = within(disclosure);
    disclosure.open = true;
    // The summary the toolbar dot lives in. The renderer must leave it
    // alone; its missing-heading fallback writes the status label here.
    const trigger = disclosure.firstElementChild;
    const dot = trigger.innerHTML;
    for (const [state, label, reading] of [
      ["operational", "All clear", "online"],
      ["degraded", "Degraded", "degraded"],
      ["downtime", "Outage", "offline"],
      ["maintenance", "Maintenance", "maintenance"],
    ]) {
      renderStatusOverview(disclosure, serviceStatus(feed(state, state)));
      expect(ui.getByText(label).dataset.health).toBe(state);
      expect(disclosure.dataset.state).toBe(state);
      expect(trigger.getAttribute("aria-label")).toBe(
        `Service status: ${label}`,
      );
      expect(trigger.innerHTML).toBe(dot);
      const rows = within(
        ui.getByRole("list", { name: "Service status" }),
      ).getAllByRole("listitem");
      expect(rows).toHaveLength(1);
      expect(within(rows[0]).getByText("Meet")).toBeTruthy();
      expect(within(rows[0]).getByText(reading).dataset.health).toBe(reading);
    }
    renderStatusOverview(disclosure, serviceStatus(null));
    expect(ui.getByText("Status unavailable").dataset.health).toBe("unknown");
    expect(ui.queryByRole("list")).toBeNull();
    expect(trigger.innerHTML).toBe(dot);
  } finally {
    dom.window.close();
  }
});
