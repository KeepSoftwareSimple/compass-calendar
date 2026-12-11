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

export function formatStatusReport({ services, label, state }) {
  const heading = state === "unknown" ? "Live status unavailable." : label;
  if (!services.length) return heading;
  const width = Math.max(...services.map(({ name }) => name.length));
  const rows = services.map(
    ({ name, state }) => `${name.padEnd(width)}  ${state}`,
  );
  return [heading, ...rows].join("\n");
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

let displayed;
function renderStatus(result) {
  if (!footer || displayed === result) return;
  displayed = result;
  footer.dataset.state = result.state;
  footer.querySelector("summary").textContent = result.label;
  footer.querySelector("pre").textContent = formatStatusReport(result);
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
