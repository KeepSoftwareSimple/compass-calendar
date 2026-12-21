import "@web/landing/marketing/marketing-chrome.css";
import { type PropsWithChildren } from "react";
import { MarketingFooter } from "@web/landing/marketing/MarketingFooter";
import {
  MarketingMasthead,
  type MastheadLiveStatus,
} from "@web/landing/marketing/MarketingMasthead";
import {
  type MarketingChromeCampaign,
  marketingLoginHref,
} from "@web/landing/marketing/marketing-chrome.copy";
import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead.presets";

export function MarketingSiteShell({
  children,
  masthead,
  campaign,
  mainClassName = "meet-landing-main",
  liveStatus,
}: PropsWithChildren<{
  masthead: MarketingMastheadConfig;
  campaign: MarketingChromeCampaign;
  mainClassName?: string;
  liveStatus?: MastheadLiveStatus;
}>) {
  return (
    <div className="site" data-document-scroll>
      <MarketingMasthead
        config={masthead}
        loginHref={marketingLoginHref(campaign)}
        liveStatus={liveStatus}
      />
      <main className={mainClassName}>{children}</main>
      <MarketingFooter />
    </div>
  );
}
