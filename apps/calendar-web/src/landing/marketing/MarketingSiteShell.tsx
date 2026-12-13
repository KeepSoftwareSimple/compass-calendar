import "@web/landing/marketing/marketing-chrome.css";
import { type PropsWithChildren } from "react";
import { MarketingFooter } from "@web/landing/marketing/MarketingFooter";
import { MarketingMasthead } from "@web/landing/marketing/MarketingMasthead";
import {
  type MarketingChromeCampaign,
  marketingLoginHref,
  marketingSignupHref,
} from "@web/landing/marketing/marketing-chrome.copy";
import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead.presets";

export function MarketingSiteShell({
  children,
  masthead,
  campaign,
  mainClassName = "meet-landing-main",
}: PropsWithChildren<{
  masthead: MarketingMastheadConfig;
  campaign: MarketingChromeCampaign;
  mainClassName?: string;
}>) {
  return (
    <div className="site" data-document-scroll>
      <MarketingMasthead
        config={masthead}
        loginHref={marketingLoginHref(campaign)}
      />
      <main className={mainClassName}>{children}</main>
      <MarketingFooter signupHref={marketingSignupHref(campaign)} />
    </div>
  );
}
