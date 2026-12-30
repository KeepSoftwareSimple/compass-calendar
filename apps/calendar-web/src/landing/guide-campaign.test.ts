import { guideCampaignHref } from "./guide-campaign";
import { expect, test } from "bun:test";

const origin = "https://compass.example";
const tagged = new URL(
  "/guides/test?utm_source=qa&utm_campaign=guide&gclid=a%26b&token=secret",
  origin,
);

test("preserves destination flags, intentional tags, and anchors", () => {
  expect(
    guideCampaignHref(
      tagged,
      "/week?from=calendar_product&utm_source=docs#try",
    ),
  ).toBe(
    "/week?from=calendar_product&utm_source=docs&utm_campaign=guide&gclid=a%26b#try",
  );
});

test("leaves external, anchor-only, and untagged destinations unchanged", () => {
  for (const href of [
    "//elsewhere.example",
    "/\\elsewhere.example",
    "https://elsewhere.example/pricing",
    "#test",
  ]) {
    expect(guideCampaignHref(tagged, href)).toBe(href);
  }
  expect(
    guideCampaignHref(new URL("/guides/test?token=ignore", origin), "/week"),
  ).toBe("/week");
});

test("forwards an opaque ChatGPT click to the existing Meetings setup CTA only", () => {
  const source = new URL(
    "/for/consultants?utm_source=chatgpt&utm_medium=paid&oppref=ref%2B%2F%3D&token=secret",
    origin,
  );
  const href = "/meetings?meetingSetup=1&from=consultants_paid_setup";
  const next = new URL(guideCampaignHref(source, href), origin);
  expect(next.searchParams.get("oppref")).toBe("ref+/=");
  expect(next.searchParams.get("from")).toBe("consultants_paid_setup");
  expect(next.searchParams.get("utm_source")).toBe("chatgpt");
  expect(next.searchParams.has("token")).toBe(false);
  expect(guideCampaignHref(source, "https://other.example/")).toBe(
    "https://other.example/",
  );
});
