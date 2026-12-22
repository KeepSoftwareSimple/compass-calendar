import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";

const posthog = initPosthog();
const landing = document.body.dataset.landing;
if (landing === "bujo") {
  posthog?.capture("bujo_landing_viewed");
} else if (landing === "compare") {
  posthog?.capture("compare_page_viewed", {
    competitor: document.body.dataset.competitor,
  });
} else if (landing === "guide") {
  posthog?.capture("guide_page_viewed", { guide: document.body.dataset.guide });
} else if (!landing) {
  posthog?.capture("homepage_viewed");
}
// Other marketing pages (data-landing="page") only need the automatic
// $pageview, which also records the visitor's UTMs and ad click id.

// desktop.js fires this once a phone visitor's reminder email is sent.
window.addEventListener("compass:homepage-reminder", () => {
  posthog?.capture("homepage_desktop_reminder_sent");
});
