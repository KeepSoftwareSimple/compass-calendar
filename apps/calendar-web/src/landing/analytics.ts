import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";

const posthog = initPosthog();
const landing = document.body.dataset.landing;
if (landing === "bujo") {
  posthog?.capture("bujo_landing_viewed");
} else if (landing === "compare") {
  posthog?.capture("compare_page_viewed", {
    competitor: document.body.dataset.competitor,
  });
} else {
  posthog?.capture("homepage_viewed");
}

// desktop.js fires this once a phone visitor's reminder email is sent.
window.addEventListener("compass:homepage-reminder", () => {
  posthog?.capture("homepage_desktop_reminder_sent");
});
