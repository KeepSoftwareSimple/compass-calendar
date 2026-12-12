import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";

const posthog = initPosthog();
const landing = document.body.dataset.landing;
if (landing === "bujo") {
  posthog?.capture("bujo_landing_viewed");
} else {
  posthog?.capture("homepage_viewed");
}

document.querySelector("[data-signup]")?.addEventListener("click", () => {
  posthog?.capture("homepage_signup_clicked", {}, { send_instantly: true });
});
// journey.js fires this once a phone visitor's reminder email is sent.
window.addEventListener("compass:homepage-reminder", () => {
  posthog?.capture("homepage_desktop_reminder_sent");
});
