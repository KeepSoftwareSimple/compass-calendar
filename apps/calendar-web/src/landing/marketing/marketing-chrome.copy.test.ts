import {
  LANDING_CALENDAR_OPEN_SOURCES,
  type LandingCalendarOpenSource,
} from "@web/landing/landing-calendar-open.util";
import {
  type MarketingChromeCampaign,
  marketingSignupHref,
} from "@web/landing/marketing/marketing-chrome.copy";
import { describe, expect, it } from "bun:test";

const CAMPAIGNS: MarketingChromeCampaign[] = [
  "homepage",
  "meet",
  "products",
  "for",
  "bujo",
];
const knownSources: string[] = LANDING_CALENDAR_OPEN_SOURCES;

/** Signup campaigns that write `from`. Keys must stay in the handoff map. */
const SIGNUP_HANDOFF_CAMPAIGNS = [
  "bujo",
] as const satisfies readonly LandingCalendarOpenSource[];

const fromValues = (href: string): string[] =>
  Array.from(href.matchAll(/[?&]from=([^&"]+)/g)).map((match) => match[1]);

describe("marketingSignupHref", () => {
  it("hands listed signup campaigns off through a known source", () => {
    for (const campaign of SIGNUP_HANDOFF_CAMPAIGNS) {
      expect(marketingSignupHref(campaign)).toBe(
        `/week?auth=signup&from=${campaign}&utm_source=landing&utm_campaign=${campaign}`,
      );
      expect(knownSources).toContain(campaign);
    }
  });

  it("leaves other signup campaigns without from, including homepage", () => {
    for (const campaign of CAMPAIGNS) {
      if ((SIGNUP_HANDOFF_CAMPAIGNS as readonly string[]).includes(campaign)) {
        continue;
      }
      expect(fromValues(marketingSignupHref(campaign))).toEqual([]);
    }
  });

  it("only writes from values the calendar handoff knows", () => {
    for (const campaign of CAMPAIGNS) {
      for (const from of fromValues(marketingSignupHref(campaign))) {
        expect(knownSources).toContain(from);
      }
    }
  });
});
