import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";

const posthog = initPosthog();
posthog?.capture("homepage_viewed");

document.querySelector("[data-signup]")?.addEventListener("click", () => {
  posthog?.capture("homepage_signup_clicked", {}, { send_instantly: true });
});
window.addEventListener("compass:homepage-demo-completed", () => {
  posthog?.capture("homepage_demo_completed");
});
