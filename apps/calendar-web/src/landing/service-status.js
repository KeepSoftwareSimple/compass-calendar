const neutral = { label: "Service status", state: "unknown" };

export function serviceStatus(feed) {
  const aggregate = feed?.data?.attributes?.aggregate_state;
  const resources = (Array.isArray(feed?.included) ? feed.included : [])
    .filter((item) => item?.type === "status_page_resource")
    .map((item) => item.attributes);
  const failures = resources.filter((item) =>
    ["degraded", "downtime"].includes(item?.status),
  );
  if (failures.length || ["downtime", "degraded"].includes(aggregate)) {
    const state =
      failures.some((item) => item.status === "downtime") ||
      aggregate === "downtime"
        ? "downtime"
        : "degraded";
    const [only] = failures;
    if (failures.length === 1 && only.public_name) {
      return {
        label:
          only.public_name +
          (only.status === "downtime" ? " offline" : " degraded"),
        state,
      };
    }
    return { label: "Service disruption", state };
  }
  if (
    aggregate === "maintenance" ||
    resources.some((item) => item?.status === "maintenance")
  ) {
    return { label: "Maintenance", state: "maintenance" };
  }
  return aggregate === "operational" &&
    resources.length &&
    resources.every((item) => item?.status === "operational")
    ? { label: "Systems online", state: "operational" }
    : neutral;
}

if (
  typeof document !== "undefined" &&
  document.querySelector("a.service-status")
) {
  const links = document.querySelectorAll("a.service-status");
  const maxAge = 360_000;
  let pending = false;
  function render({ label, state }) {
    for (const link of links) {
      link.textContent = label;
      link.dataset.state = state;
    }
  }
  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch(new URL("index.json", links[0].href), {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok || Number(response.headers.get("age")) * 1000 > maxAge) {
        render(neutral);
      } else {
        render(serviceStatus(await response.json()));
      }
    } catch {
      render(neutral);
    } finally {
      pending = false;
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      render(neutral);
      void refresh();
    }
  });
  window.addEventListener("pageshow", () => {
    render(neutral);
    void refresh();
  });
  setInterval(refresh, 180_000);
  void refresh();
}
