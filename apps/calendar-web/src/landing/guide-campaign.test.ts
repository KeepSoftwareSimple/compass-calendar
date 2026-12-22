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
