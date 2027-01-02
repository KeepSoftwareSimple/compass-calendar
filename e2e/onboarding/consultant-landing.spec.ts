import { expect, test } from "@playwright/test";

for (const width of [320, 1280]) {
  test(`consultant offer, interactive guest previews and fee calculator fit ${width}px`, async ({
    page,
    baseURL,
  }) => {
    // Local CI only. No signup, billing, or analytics request is sent.
    if (!baseURL) throw new Error("Expected the configured CI base URL.");
    const origin = new URL(baseURL).origin;
    await page.route("**/*", (route) => {
      const request = route.request();
      if (
        request.method() !== "GET" ||
        new URL(request.url()).origin !== origin
      ) {
        return route.abort();
      }
      return route.continue();
    });
    await page.setViewportSize({ width, height: 760 });
    // Exercise both supported ad networks on the real CTA without exporting
    // any test conversion. A reference supplied by ChatGPT is kept opaque.
    const adClick =
      width === 320
        ? "utm_source=chatgpt&utm_medium=paid&utm_campaign=consultants_meetings&oppref=ref%2B%2F%3D"
        : "utm_source=qa&gclid=a%26b";
    await page.goto(
      `/for/consultants?${adClick}&from=bad&auth=bad&meetingSetup=0&token=ignore`,
    );
    const forwarded = adClick.replace(/&oppref=[^&]*/, "");
    if (width === 320) {
      const consent = page.getByRole("checkbox", {
        name: /Allow Compass to tell OpenAI/,
      });
      await expect(consent).toBeVisible();
      await expect(consent).not.toBeChecked();
      expect(
        await page.evaluate(() =>
          localStorage.getItem("compass.analytics.ad-click"),
        ),
      ).toBeNull();
      await consent.check();
      expect(
        await page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("compass.analytics.ad-click") ?? "{}",
            ).id,
        ),
      ).toBe("ref+/=");
      await consent.uncheck();
      expect(
        await page.evaluate(() =>
          localStorage.getItem("compass.analytics.ad-click"),
        ),
      ).toBeNull();
      await consent.check();
    }
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Your next client call, booked and paid.",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Try paid bookings free for 30 days.", { exact: true }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: "The fine print" }),
    ).toHaveAttribute("href", `/meet?${forwarded}#booking-link-guarantee`);

    await expect(
      page.getByText("Your booking link goes down? Get a year free."),
    ).toBeVisible();
    await expect(
      page.getByText("at least one continuous minute because of Compass", {
        exact: false,
      }),
    ).toBeVisible();
    const sample = page.getByRole("group", {
      name: "Interactive sample booking page",
    });
    const details = page.getByRole("group", { name: "Sample guest details" });
    const confirmation = page.getByRole("group", {
      name: "Sample confirmation screen",
    });
    await expect(sample).toBeVisible();
    if (width === 1280) {
      // Match the Calendar product's hard-edged card and hover lift.
      const cardShadow = () =>
        sample.evaluate((el) => getComputedStyle(el.parentElement!).boxShadow);
      expect(await cardShadow()).toContain("4px 4px 0px");
      await sample.hover();
      await expect.poll(cardShadow).toContain("7px 7px 0px");
    }
    await expect(
      sample.getByText("Sample times · Denver (MST)", { exact: true }),
    ).toBeVisible();
    await expect(details).toBeVisible();
    await expect(confirmation).toBeVisible();
    const paidType = sample.getByRole("button", {
      name: /Architecture review/,
    });
    await expect(paidType).toHaveAttribute("aria-pressed", "true");
    await expect(sample.getByRole("button").first()).toHaveText(
      /Architecture review/,
    );
    await expect(details.getByText("Pay $150.00 with Stripe")).toBeVisible();
    await sample.getByRole("button", { name: /Intro call/ }).click();
    await expect(details.getByText("Confirm booking")).toBeVisible();
    await expect(details.getByText("20 minutes")).toBeVisible();
    await sample.getByRole("button", { name: /Architecture review/ }).click();
    await sample.getByRole("button", { name: "January 7" }).click();
    await sample.getByRole("button", { name: "2:00 PM" }).click();
    await expect(details.getByText("Thu, Jan 7, 2:00 PM")).toBeVisible();
    await expect(confirmation.getByText("Thu, Jan 7, 2:00 PM")).toBeVisible();
    await expect(details.getByText("Pay $150.00 with Stripe")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Resources", exact: true }),
    ).toBeVisible();
    const footerFont = await page
      .getByRole("heading", { name: "Resources", exact: true })
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(footerFont).toBeLessThanOrEqual(17);
    await expect(
      page.getByText("Try choosing a meeting, day, and time.", {
        exact: false,
      }),
    ).toHaveCount(0);
    await expect(
      page.getByText("No more invoicing or nagging.", { exact: false }),
    ).toBeVisible();

    const ctas = page.getByRole("link", { name: "Create your booking link" });
    await expect(ctas).toHaveCount(2);
    const expected = `/meetings?meetingSetup=1&from=consultants_paid_setup&${forwarded}`;
    await expect(ctas.first()).toBeVisible();
    for (const cta of [ctas.first(), ctas.last()]) {
      await expect(cta).toHaveCSS("align-items", "center");
      await expect(cta).toHaveCSS("justify-content", "center");
      await expect(cta).toHaveCSS("text-align", "center");
    }
    const heading = page.getByRole("heading", { level: 1 });
    const offer = page.getByText("Free booking link. Paid bookings from", {
      exact: false,
    });
    const headingBox = await heading.boundingBox();
    const ctaBox = await ctas.first().boundingBox();
    const offerBox = await offer.boundingBox();
    expect(headingBox).not.toBeNull();
    expect(ctaBox).not.toBeNull();
    expect(offerBox).not.toBeNull();
    expect(headingBox!.y + headingBox!.height).toBeLessThan(ctaBox!.y);
    expect(ctaBox!.y + ctaBox!.height).toBeLessThan(offerBox!.y);
    await expect(
      page.getByRole("link", { name: "Switch from Calendly" }),
    ).toHaveAttribute("href", `/for/calendly-users?${forwarded}`);
    await expect(ctas.first()).toHaveAttribute("href", expected);
    await expect(ctas.last()).toHaveAttribute("href", expected);

    const price = page.getByRole("spinbutton", { name: "Price per session" });
    const plus = page.getByRole("button", {
      name: "Increase price per session",
    });
    const minus = page.getByRole("button", {
      name: "Decrease price per session",
    });
    await expect(plus).toBeVisible();
    await expect(minus).toBeVisible();
    const box = await plus.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await plus.click();
    await expect(price).toHaveValue("151");
    await minus.click();
    await expect(price).toHaveValue("150");
    await price.fill("300");
    await expect(
      page.getByRole("cell", { name: "$79.99", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("$2,784.12", { exact: true }).first(),
    ).toBeVisible();
    await page
      .getByRole("spinbutton", { name: "Paid sessions a month" })
      .fill("0");
    await expect(
      page.getByText("more in estimated fees per year"),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}
