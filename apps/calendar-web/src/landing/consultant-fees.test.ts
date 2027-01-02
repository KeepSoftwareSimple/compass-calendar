import { BILLING_PLAN } from "@core/constants/billing.constants";
import { monthlyFees } from "@web/landing/consultant-fees";
import { guideCampaignHref } from "@web/landing/guide-campaign";
import { describe, expect, it } from "bun:test";

const compassMonthly = BILLING_PLAN.DISPLAY_PRICE.amount / 100;
const cents = (n: number) => Math.round(n * 100);

describe("consultant fee calculator", () => {
  it("matches the numbers the page shows before the script runs", async () => {
    const html = await Bun.file(`${import.meta.dir}/consultants.html`).text();
    expect(html).toContain(`data-compass-monthly="${compassMonthly}"`);
    expect(html).toContain('name="price" type="number"');
    expect(html).toContain('value="150"');
    expect(html).toContain('value="8"');

    const shown = {
      compass: "$45.19",
      topmate: "$156.00",
      tidycal: "$37.55",
      calendly: "$49.20",
    } as const;
    for (const [tool, amount] of Object.entries(shown)) {
      expect(html).toContain(`data-fee="${tool}">${amount}<`);
      const fees = monthlyFees(
        tool as keyof typeof shown,
        150,
        8,
        compassMonthly,
      );
      expect(`$${(cents(fees) / 100).toFixed(2)}`).toBe(amount);
    }
  });

  it("keeps the TidyCal guest surcharge out of host fees", () => {
    expect(cents(monthlyFees("tidycal", 100, 5, compassMonthly))).toBe(
      cents(505 * 0.029 + 5 * 0.3),
    );
    expect(cents(monthlyFees("tidycal", 300, 10, compassMonthly))).toBe(
      cents(3030 * 0.029 + 10 * 0.3),
    );
  });

  it("shows a CTA, consultant offer, and clear fee disclosure", async () => {
    const html = await Bun.file(`${import.meta.dir}/consultants.html`).text();
    const hero = html.slice(0, html.indexOf('id="fees"'));
    expect(hero).toContain(
      'data-guide-campaign href="/meetings?meetingSetup=1&amp;from=consultants_paid_setup"',
    );
    expect(hero).toContain("Your next client call, booked and paid.");
    expect(hero).toContain("free discovery calls and paid consultations");
    expect(hero).toContain("Standard Stripe processing fees apply");
    expect(hero).toContain("Create your booking link");
    expect(hero).toContain("Your booking link goes down? Get a year free.");
    expect(hero).toContain("at least one continuous minute because of Compass");
    expect(hero).not.toContain("Try choosing a meeting, day, and time.");
    expect(hero).toContain("No more invoicing or nagging.");
    expect(html).toContain("Try paid bookings free for 30 days.");
    expect(html).toContain(
      "Connect Stripe, then start your trial if eligible.",
    );
    expect(html).toContain("No Compass billing card or automatic charge.");
    expect(html).toContain("Continue for $7.99/month if you subscribe.");
    expect(html).toContain(
      "New paid bookings pause unless you have paid access.",
    );

    // The paid-intent entry still starts the free draft, not a billing checkout.
    const source = new URL(
      "https://www.compasscalendar.com/for/consultants?utm_source=qa&gclid=qa&from=bad&auth=bad&meetingSetup=0&token=ignore",
    );
    const href = "/meetings?meetingSetup=1&from=consultants_paid_setup";
    const destination = new URL(guideCampaignHref(source, href), source.origin);
    expect(destination.pathname).toBe("/meetings");
    expect(Object.fromEntries(destination.searchParams)).toEqual({
      meetingSetup: "1",
      from: "consultants_paid_setup",
      utm_source: "qa",
      gclid: "qa",
    });
  });

  it("charges only plan prices when there are no sessions", () => {
    expect(monthlyFees("compass", 200, 0, compassMonthly)).toBe(compassMonthly);
    expect(monthlyFees("topmate", 200, 0, compassMonthly)).toBe(0);
    expect(monthlyFees("calendly", 200, 0, compassMonthly)).toBe(12);
  });

  it("treats blank or negative input as zero", () => {
    expect(monthlyFees("topmate", Number.NaN, 4, compassMonthly)).toBe(0);
    expect(monthlyFees("topmate", -50, 4, compassMonthly)).toBe(0);
  });
});
