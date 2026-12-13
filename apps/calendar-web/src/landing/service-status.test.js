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
  wrapMarketingFooterPirateForStatus,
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

// The disclosure the build ships, footer pirate and all, so a markup change
// that hides `.status-overview-label` from the renderer fails here instead of
// quietly overwriting the pirate in production.
async function landingDisclosure(page = "index.html") {
  const chrome = MARKETING_CHROME_BY_PAGE[page];
  let html = await Bun.file(new URL(page, import.meta.url)).text();
  if (chrome) {
    html = injectMarketingChrome(html, chrome);
    html = wrapMarketingFooterPirateForStatus(html);
  }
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
    serviceStatus(feed("operational", "operational", "downtime")).label,
  ).toBe("Meet offline");
  expect(serviceStatus(feed("degraded", "degraded")).label).toBe(
    "Meet degraded",
  );
  expect(serviceStatus(feed("downtime", "degraded", "downtime")).label).toBe(
    "Service disruption",
  );
});

test("reports online only for monitored and operational resources", () => {
  expect(serviceStatus(feed("operational", "operational")).label).toBe(
    "Systems online",
  );
  for (const payload of [
    null,
    {},
    feed("operational"),
    feed("operational", "not_monitored"),
  ]) {
    expect(serviceStatus(payload).label).toBe("Service status");
  }
  expect(serviceStatus(feed("maintenance", "maintenance")).label).toBe(
    "Maintenance",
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
    "Meet degraded\nCalendar  online\nMeet      degraded\nSync      unknown",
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
    clock.mockReturnValue(180999);
    expect(await read()).toBe(await first);
    expect(request).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(181000);
    request.mockRejectedValue(new Error("offline"));
    expect((await read()).state).toBe("unknown");
    expect((await read()).services).toEqual([]);
    expect(request).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(361000);
    request.mockResolvedValue(
      Response.json(feed("operational", "operational"), {
        headers: { age: "361" },
      }),
    );
    expect((await read()).state).toBe("unknown");
    clock.mockReturnValue(541000);
    request.mockResolvedValue(
      Response.json(feed("operational", "operational")),
    );
    expect((await read()).state).toBe("operational");
  } finally {
    request.mockRestore();
    clock.mockRestore();
  }
});

test("the footer pirate opens the status and the product menu trigger is not inside it", async () => {
  for (const page of ["index.html", "bujo.html", "for.html"]) {
    const [dom, disclosure] = await landingDisclosure(page);
    try {
      const { document } = dom.window;
      expect(disclosure.closest(".site-footer")).toBeTruthy();
      expect(disclosure.querySelector("summary .site-pirate")).toBeTruthy();
      const brand = document.querySelector(".compass-product-menu__trigger");
      expect(brand?.tagName).toBe("BUTTON");
      expect(brand?.getAttribute("aria-haspopup")).toBe("menu");
      expect(brand?.closest("details")).toBeNull();
    } finally {
      dom.window.close();
    }
  }
});

test("the panel updates its heading and readings while the pirate trigger stays intact", async () => {
  const [dom, disclosure] = await landingDisclosure();
  try {
    const ui = within(disclosure);
    disclosure.open = true;
    // The summary the footer pirate lives in. The renderer must leave it
    // alone; its missing-heading fallback writes the status label here.
    const trigger = disclosure.firstElementChild;
    const pirate = trigger.innerHTML;
    for (const [state, label, reading] of [
      ["operational", "All clear", "online"],
      ["degraded", "Degraded", "degraded"],
      ["downtime", "Outage", "offline"],
      ["maintenance", "Maintenance", "maintenance"],
    ]) {
      renderStatusOverview(disclosure, serviceStatus(feed(state, state)));
      expect(ui.getByText(label).dataset.health).toBe(state);
      expect(trigger.innerHTML).toBe(pirate);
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
    expect(trigger.innerHTML).toBe(pirate);
  } finally {
    dom.window.close();
  }
});
