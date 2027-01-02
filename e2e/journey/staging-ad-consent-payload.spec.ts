import { expect, test } from "@playwright/test";
import { gunzipSync } from "node:zlib";

const STAGING = "https://staging.compasscalendar.com";
const ANALYTICS = "https://c.compasscalendar.com";
const FIXTURE = "qa-intercept-only";
const REFERENCE = `${FIXTURE}+/=`;
const ATTRIBUTION_KEYS = [
  "ad_oppref",
  "ad_click_at",
  "ad_click_kind",
  "ad_click_campaign",
  "ad_measurement_consent_at",
] as const;
const AD_TAGS = new URLSearchParams({
  utm_source: "chatgpt",
  utm_medium: "paid",
  utm_campaign: "consultants_meetings",
  oppref: REFERENCE,
});

interface Envelope {
  event: string;
  properties: Record<string, unknown>;
}

interface FixturePosthogClient {
  set_config: (config: { opt_out_useragent_filter: boolean }) => void;
  register: (properties: Record<string, boolean>) => void;
  capture: (
    event: string,
    properties: Record<string, string | boolean>,
    options: { send_instantly: boolean },
  ) => unknown;
}

type FixtureWindow = Window & {
  __COMPASS_E2E_TEST__?: boolean;
  __compassPosthogClient?: FixturePosthogClient;
};

function decompress(buffer: Buffer): Buffer {
  return buffer[0] === 31 && buffer[1] === 139 ? gunzipSync(buffer) : buffer;
}

/** Decode the actual SDK request body, not a mocked capture result. */
function decodeEnvelopes(body: Buffer | null): Envelope[] {
  if (!body) return [];
  try {
    let raw = decompress(body).toString("utf8");
    if (raw.startsWith("data=")) {
      const data = new URLSearchParams(raw).get("data");
      if (!data) return [];
      raw = decompress(Buffer.from(data, "base64")).toString("utf8");
    }
    const decoded: unknown = JSON.parse(raw);
    const events =
      decoded && typeof decoded === "object" && "batch" in decoded
        ? decoded.batch
        : decoded;
    return (Array.isArray(events) ? events : [events]).filter(
      (event): event is Envelope =>
        !!event &&
        typeof event === "object" &&
        typeof event.event === "string" &&
        !!event.properties &&
        typeof event.properties === "object",
    );
  } catch {
    return [];
  }
}

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});

for (const choice of ["decline", "consent", "withdraw"] as const) {
  test(`staging SDK registration payload: ${choice}`, async ({
    page,
    baseURL,
  }) => {
    test.skip(
      !baseURL || new URL(baseURL).origin !== STAGING,
      "The intercepted payload fixture runs against staging only",
    );
    const packets: Envelope[] = [];
    await page.addInitScript(() => {
      (window as FixtureWindow).__COMPASS_E2E_TEST__ = true;
    });
    // No real signup, account, booking, payment, or analytics submission.
    // All outbound POSTs either get a local response or are aborted.
    await page.context().route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const method = request.method();
      if (url.origin === STAGING && (method === "GET" || method === "HEAD")) {
        return route.continue();
      }
      if (url.origin === ANALYTICS) {
        if (method === "POST") {
          const flags = url.pathname === "/flags/";
          if (!flags)
            packets.push(...decodeEnvelopes(request.postDataBuffer()));
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: flags
              ? '{"featureFlags":{},"featureFlagPayloads":{}}'
              : '{"status":1}',
          });
        }
        // The SDK can load its actual public configuration and runtime assets.
        if (
          method === "GET" &&
          (url.pathname.startsWith("/static/") ||
            /^\/array\/[^/]+\/config\.js$/.test(url.pathname))
        ) {
          return route.continue();
        }
        if (method === "GET" && url.pathname === "/api/surveys/") {
          return route.fulfill({
            contentType: "application/json",
            body: '{"surveys":[]}',
          });
        }
      }
      return route.abort();
    });

    await page.goto(`/for/consultants?${AD_TAGS}`);
    const checkbox = page.getByRole("checkbox", {
      name: /Allow Compass to tell OpenAI/,
    });
    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();
    if (choice !== "decline") await checkbox.check();
    if (choice === "withdraw") await checkbox.uncheck();
    await page
      .getByRole("link", { name: "Create your booking link" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/meetings\?/);
    const destination = new URL(page.url());
    expect(destination.searchParams.get("utm_campaign")).toBe(
      "consultants_meetings",
    );
    expect(destination.searchParams.has("oppref")).toBe(false);
    await page.waitForFunction(
      () => !!(window as FixtureWindow).__compassPosthogClient,
    );
    await page.evaluate((fixture) => {
      const sdk = (window as FixtureWindow).__compassPosthogClient;
      if (!sdk) throw new Error("Analytics SDK was not initialized");
      // SDK bot filtering deliberately suppresses Playwright captures before
      // the app's before_send filters. Relax it only in this disposable local
      // interception fixture; product config and external exports stay intact.
      sdk.set_config({ opt_out_useragent_filter: true });
      const flags = { is_synthetic: true, $internal_or_test_user: true };
      sdk.register(flags);
      const properties = { ...flags, method: "email", qa_fixture: fixture };
      // Explicit synthetic stand-in for the real signup coordinator. The
      // actual SDK serializes and attempts the request, intercepted above.
      sdk.capture("signup_completed", properties, { send_instantly: true });
      sdk.capture(
        "signup_step_viewed",
        { ...properties, step: "account_created" },
        { send_instantly: true },
      );
    }, FIXTURE);

    const fixturePackets = () =>
      packets.filter((packet) => packet.properties.qa_fixture === FIXTURE);
    await expect.poll(() => fixturePackets().length).toBe(2);
    const signupPackets = fixturePackets().filter(
      (packet) => packet.event === "signup_completed",
    );
    expect(signupPackets).toHaveLength(1);
    const signup = signupPackets[0]!.properties;
    expect(signup.environment).toBe("staging");
    expect(signup.is_synthetic).toBe(true);
    expect(signup.$internal_or_test_user).toBe(true);
    expect(signup.method).toBe("email");
    if (choice === "consent") {
      expect(signup.ad_oppref).toBe(REFERENCE);
      expect(signup.ad_click_kind).toBe("oppref");
      expect(signup.ad_click_campaign).toBe("consultants_meetings");
      expect(typeof signup.ad_click_at).toBe("number");
      expect(typeof signup.ad_measurement_consent_at).toBe("number");
      expect(Number(signup.ad_measurement_consent_at)).toBeGreaterThanOrEqual(
        Number(signup.ad_click_at),
      );
      expect(Number(signup.ad_measurement_consent_at)).toBeLessThanOrEqual(
        Date.now(),
      );
    } else {
      for (const key of ATTRIBUTION_KEYS)
        expect(signup).not.toHaveProperty(key);
    }
    for (const packet of packets.filter(
      (p) => p.event !== "signup_completed",
    )) {
      for (const key of ATTRIBUTION_KEYS) {
        expect(packet.properties).not.toHaveProperty(key);
      }
    }
  });
}
