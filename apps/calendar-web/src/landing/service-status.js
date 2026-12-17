// Often enough that the toolbar dot turns yellow and back without a reload.
const refreshInterval = 60_000;
const unavailable = { state: "unknown", services: [] };
const serviceLabels = new Map([
  ["operational", "online"],
  ["downtime", "offline"],
  ["degraded", "degraded"],
  ["maintenance", "maintenance"],
]);

export function serviceStatus(feed) {
  const aggregate = feed?.data?.attributes?.aggregate_state;
  const services = (Array.isArray(feed?.included) ? feed.included : [])
    .filter((item) => item?.type === "status_page_resource")
    .map(({ attributes }) => ({
      name:
        typeof attributes?.public_name === "string" &&
        attributes.public_name.trim()
          ? attributes.public_name.trim()
          : "Unnamed service",
      state: serviceLabels.get(attributes?.status) || "unknown",
    }));
  const failures = services.filter(({ state }) =>
    ["offline", "degraded"].includes(state),
  );
  if (failures.length || ["downtime", "degraded"].includes(aggregate)) {
    const state =
      aggregate === "downtime" || failures.some((s) => s.state === "offline")
        ? "downtime"
        : "degraded";
    return { state, services };
  }
  if (
    aggregate === "maintenance" ||
    services.some((s) => s.state === "maintenance")
  ) {
    return { state: "maintenance", services };
  }
  if (
    aggregate === "operational" &&
    services.length &&
    services.every((s) => s.state === "online")
  ) {
    return { state: "operational", services };
  }
  return { ...unavailable, services };
}

const overviewLabels = {
  operational: "All clear",
  downtime: "Outage",
  degraded: "Degraded",
  maintenance: "Maintenance",
  unknown: "Status unavailable",
};

function stateText(doc, label, state) {
  const text = doc.createElement("span");
  text.dataset.health = state;
  text.textContent = label;
  return text;
}

function reportParts({ services, state }, mark) {
  // The overall reading, so a lone failure isn't listed twice.
  const heading =
    state === "unknown" ? "Live status unavailable." : overviewLabels[state];
  const parts = [mark(heading, state)];
  const width = services.reduce(
    (max, service) => Math.max(max, service.name.length),
    0,
  );
  for (const service of services) {
    parts.push(
      `\n${service.name.padEnd(width)}  `,
      mark(service.state, service.state),
    );
  }
  return parts;
}

export function formatStatusReport(snapshot) {
  return reportParts(snapshot, (text) => text).join("");
}

export function renderTerminalStatus(line, snapshot) {
  if (line.textContent !== formatStatusReport(snapshot)) {
    line.replaceChildren(
      ...reportParts(snapshot, (label, state) =>
        stateText(line.ownerDocument, label, state),
      ),
    );
  }
}

// One request per interval across the header, the terminal and visibility changes.
// Cache failures too so typing "status" during an outage can't hammer the feed.
export function createStatusReader(url) {
  let cached = unavailable;
  let nextCheck = 0;
  let pending;
  async function load() {
    try {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok || Number(response.headers.get("age")) * 1000 > 360_000)
        return unavailable;
      return serviceStatus(await response.json());
    } catch {
      return unavailable;
    }
  }
  return async () => {
    if (pending) return pending;
    if (Date.now() < nextCheck) return cached;
    nextCheck = Date.now() + refreshInterval;
    pending = load().then((result) => {
      cached = result;
      pending = undefined;
      return cached;
    });
    return pending;
  };
}

const disclosure =
  typeof document !== "undefined" &&
  document.querySelector("details.service-status");
const readStatus = disclosure
  ? createStatusReader(
      new URL("index.json", disclosure.querySelector("a").href),
    )
  : async () => unavailable;

export function renderStatusOverview(disclosure, result) {
  const doc = disclosure.ownerDocument;
  disclosure.dataset.state = result.state;
  const label = overviewLabels[result.state];
  const heading = disclosure.querySelector(".status-overview-label");
  if (heading) {
    heading.textContent = label;
    heading.dataset.health = result.state;
    disclosure
      .querySelector("summary")
      ?.setAttribute("aria-label", `Service status: ${label}`);
  } else {
    // A cached landing page may still use its footer summary for the reading.
    const summary = disclosure.querySelector("summary");
    summary.textContent = label;
    summary.setAttribute("aria-label", `${label}, service status`);
  }

  const list = disclosure.querySelector("ul");
  if (!list) {
    // An already-open page can still have the previous disclosure markup.
    const report = disclosure.querySelector("pre");
    if (report) report.textContent = formatStatusReport(result);
    return;
  }
  list.replaceChildren(
    ...result.services.map(({ name, state }) => {
      const row = doc.createElement("li");
      const service = doc.createElement("span");
      service.textContent = name;
      row.append(service, stateText(doc, state, state));
      return row;
    }),
  );
  list.hidden = !result.services.length;
  const fallback = disclosure.querySelector("p");
  if (fallback) fallback.hidden = !list.hidden;
}

let displayed;
function renderStatus(result) {
  if (!disclosure || displayed === result) return;
  renderStatusOverview(disclosure, result);
  displayed = result;
}

export async function readLandingStatus() {
  const result = await readStatus();
  if (disclosure && !document.hidden) renderStatus(result);
  return result;
}

if (disclosure) {
  const summary = disclosure.querySelector("summary");
  function refresh() {
    if (document.hidden) renderStatus(unavailable);
    else void readLandingStatus();
  }

  disclosure.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") disclosure.open = true;
  });
  disclosure.addEventListener("pointerleave", () => {
    if (!disclosure.contains(document.activeElement)) disclosure.open = false;
  });
  disclosure.addEventListener("focusin", (event) => {
    if (event.target.matches(":focus-visible")) disclosure.open = true;
  });
  disclosure.addEventListener("focusout", (event) => {
    if (!disclosure.contains(event.relatedTarget)) disclosure.open = false;
  });
  document.addEventListener("pointerdown", (event) => {
    if (!disclosure.contains(event.target)) disclosure.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !disclosure.open) return;
    if (disclosure.contains(document.activeElement)) summary.focus();
    disclosure.open = false;
  });
  disclosure.addEventListener("toggle", () => {
    if (disclosure.open) refresh();
  });
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  setInterval(refresh, refreshInterval);
  refresh();
}
