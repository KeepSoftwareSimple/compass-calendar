import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";

const posthog = initPosthog();
posthog?.capture("homepage_viewed");

function captureSignup() {
  posthog?.capture("homepage_signup_clicked", {}, { send_instantly: true });
}

document
  .querySelector("[data-signup]")
  ?.addEventListener("click", captureSignup);
window.addEventListener("compass:homepage-signup", captureSignup);
