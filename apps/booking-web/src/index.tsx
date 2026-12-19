import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";

initPosthog();

// A guest on a host's page (/meet/:slug): fetch page meta and the first month
// of open times now, in parallel with the app's own chunks, rather than once
// React and the page component have loaded. Cancel, reschedule, and
// confirmation links are two segments deep and skip this; so does /meet.
if (/^\/(?:meet|book)\/[^/]+\/?$/.test(window.location.pathname)) {
  void import("@booking-web/booking/public-booking-route-prefetch")
    .then(({ prefetchPublicBookingRoute }) =>
      prefetchPublicBookingRoute(window.location),
    )
    .catch(() => {
      // The page fetches for itself when it mounts.
    });
}

void import("./app.bootstrap")
  .then(({ bootstrapApp }) => bootstrapApp())
  .catch((error) => {
    console.error("Failed to initialize booking-web:", error);
    const container = document.getElementById("root");
    if (!container) return;
    container.innerHTML =
      '<main style="align-items:center;display:flex;flex-direction:column;height:100vh;justify-content:center;padding:1.5rem;text-align:center"><h1>Could not load booking</h1><p>The meeting page failed to start.</p><button type="button">Reload</button></main>';
    container.querySelector("button")?.addEventListener("click", () => {
      window.location.reload();
    });
  });
