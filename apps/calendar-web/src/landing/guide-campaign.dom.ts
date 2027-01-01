import {
  grantChatgptMeasurement,
  hasChatgptMeasurementConsent,
  isChatgptMeasurementOffer,
  stripChatgptReferenceFromAddress,
  withdrawChatgptMeasurement,
} from "@web/auth/posthog/ad-click.util";
import { guideCampaignHref } from "./guide-campaign";

const source = new URL(window.location.href);
const visitedAt = Date.now();
// The marked consultant page runs this module before its analytics bundle.
// Keep the original reference only in memory until the optional choice.
if (source.searchParams.has("oppref")) withdrawChatgptMeasurement();
stripChatgptReferenceFromAddress();
const offer = document.querySelector<HTMLFieldSetElement>(
  "[data-ad-measurement]",
);
const checkbox = offer?.querySelector<HTMLInputElement>("input");
if (
  offer &&
  checkbox &&
  (isChatgptMeasurementOffer(source.search) || hasChatgptMeasurementConsent())
) {
  offer.hidden = false;
  checkbox.checked = hasChatgptMeasurementConsent();
  checkbox.addEventListener("change", () => {
    if (!checkbox.checked) {
      withdrawChatgptMeasurement();
    } else {
      checkbox.checked = grantChatgptMeasurement(source.search, visitedAt);
    }
  });
}

for (const link of document.querySelectorAll<HTMLAnchorElement>(
  "a[data-guide-campaign][href]",
)) {
  const href = link.getAttribute("href");
  if (!href) continue;
  const destination = guideCampaignHref(source, href);
  if (destination !== href) link.setAttribute("href", destination);
}
