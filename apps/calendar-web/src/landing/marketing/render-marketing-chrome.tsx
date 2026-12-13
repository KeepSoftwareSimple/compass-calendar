import { renderToStaticMarkup } from "react-dom/server";
import { MarketingFooter } from "@web/landing/marketing/MarketingFooter";
import { MarketingMasthead } from "@web/landing/marketing/MarketingMasthead";
import {
  type MarketingChromeCampaign,
  marketingLoginHref,
  marketingSignupHref,
} from "@web/landing/marketing/marketing-chrome.copy";
import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead.presets";

export function renderMarketingMastheadHtml(
  config: MarketingMastheadConfig,
  campaign: MarketingChromeCampaign,
): string {
  return renderToStaticMarkup(
    <MarketingMasthead
      config={config}
      loginHref={marketingLoginHref(campaign)}
      loginId={campaign === "homepage" ? "login-link" : undefined}
    />,
  );
}

export function renderMarketingFooterHtml(
  campaign: MarketingChromeCampaign,
): string {
  return renderToStaticMarkup(
    <MarketingFooter signupHref={marketingSignupHref(campaign)} />,
  );
}

export function injectMarketingChrome(
  html: string,
  options: {
    masthead: MarketingMastheadConfig;
    campaign: MarketingChromeCampaign;
  },
): string {
  const masthead = renderMarketingMastheadHtml(
    options.masthead,
    options.campaign,
  );
  const footer = renderMarketingFooterHtml(options.campaign);
  return html
    .replace("<!-- compass-marketing-masthead -->", masthead)
    .replace("<!-- compass-marketing-footer -->", footer);
}
