const refreshInterval = 180_000;
const unavailable = { label: "Service status", state: "unknown", services: [] };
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
    const label =
      failures.length === 1
        ? `${failures[0].name} ${failures[0].state}`
        : "Service disruption";
    return { label, state, services };
  }
  if (
    aggregate === "maintenance" ||
    services.some((s) => s.state === "maintenance")
  ) {
    return { label: "Maintenance", state: "maintenance", services };
  }
  if (
    aggregate === "operational" &&
    services.length &&
    services.every((s) => s.state === "online")
  ) {
    return { label: "Systems online", state: "operational", services };
  }
  return { ...unavailable, services };
}

const footerLabels = {
  operational: "All clear",
  downtime: "Outage",
  degraded: "Degraded",
  maintenance: "Maintenance",
  unknown: "Status",
};

function stateText(doc, label, state) {
  const text = doc.createElement("span");
  text.dataset.health = state;
  text.textContent = label;
  return text;
}

function reportParts({ services, label, state }, mark) {
  const heading = state === "unknown" ? "Live status unavailable." : label;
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

// One request per interval across the footer, the terminal and visibility changes.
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

const footer =
  typeof document !== "undefined" &&
  document.querySelector("details.service-status");
const readStatus = footer
  ? createStatusReader(new URL("index.json", footer.querySelector("a").href))
  : async () => unavailable;

export function renderStatusOverview(footer, result) {
  const doc = footer.ownerDocument;
  footer.dataset.state = result.state;
  const summary = footer.querySelector("summary");
  summary.textContent = footerLabels[result.state];
  summary.setAttribute("aria-label", `${summary.textContent}, service status`);

  const list = footer.querySelector("ul");
  if (!list) {
    // An already-open page can still have the previous footer markup.
    const report = footer.querySelector("pre");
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
  footer.querySelector("p").hidden = !list.hidden;
}

let displayed;
function renderStatus(result) {
  if (!footer || displayed === result) return;
  renderStatusOverview(footer, result);
  displayed = result;
}

export async function readLandingStatus() {
  const result = await readStatus();
  if (footer && !document.hidden) renderStatus(result);
  return result;
}

if (footer) {
  const summary = footer.querySelector("summary");
  function refresh() {
    if (document.hidden) renderStatus(unavailable);
    else void readLandingStatus();
  }

  footer.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") footer.open = true;
  });
  footer.addEventListener("pointerleave", () => {
    if (!footer.contains(document.activeElement)) footer.open = false;
  });
  footer.addEventListener("focusin", (event) => {
    if (event.target.matches(":focus-visible")) footer.open = true;
  });
  footer.addEventListener("focusout", (event) => {
    if (!footer.contains(event.relatedTarget)) footer.open = false;
  });
  document.addEventListener("pointerdown", (event) => {
    if (!footer.contains(event.target)) footer.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !footer.open) return;
    if (footer.contains(document.activeElement)) summary.focus();
    footer.open = false;
  });
  footer.addEventListener("toggle", () => {
    if (footer.open) refresh();
  });
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  setInterval(refresh, refreshInterval);
  refresh();
}
