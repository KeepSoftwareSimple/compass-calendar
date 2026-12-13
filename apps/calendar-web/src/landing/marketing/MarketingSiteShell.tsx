import "@web/landing/marketing/marketing-chrome.css";
import { type PropsWithChildren } from "react";
import { MarketingFooter } from "@web/landing/marketing/MarketingFooter";
import { MarketingMasthead } from "@web/landing/marketing/MarketingMasthead";
import {
  type MarketingChromeCampaign,
  marketingLoginHref,
  marketingSignupHref,
} from "@web/landing/marketing/marketing-chrome.copy";
import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead-path";

export function MarketingSiteShell({
  children,
  masthead,
  campaign,
  mainClassName,
}: PropsWithChildren<{
  masthead: MarketingMastheadConfig;
  campaign: MarketingChromeCampaign;
  mainClassName?: string;
}>) {
  return (
    <div
      className={
        campaign === "meet"
          ? "meet-landing-shell marketing-site site"
          : "marketing-site site"
      }
      data-document-scroll
    >
      <MarketingMasthead
        config={masthead}
        loginHref={marketingLoginHref(campaign)}
      />
      <main className={mainClassName ?? "marketing-site-main"}>{children}</main>
      <MarketingFooter signupHref={marketingSignupHref(campaign)} />
    </div>
  );
}
