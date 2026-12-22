import { guideCampaignHref } from "./guide-campaign";

const source = new URL(window.location.href);
for (const link of document.querySelectorAll<HTMLAnchorElement>(
  "a[data-guide-campaign][href]",
)) {
  const href = link.getAttribute("href");
  if (!href) continue;
  const destination = guideCampaignHref(source, href);
  if (destination !== href) link.setAttribute("href", destination);
}
