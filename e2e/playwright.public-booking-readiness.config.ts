import { defineRemoteConfig } from "./remote-config.util";

// This reads a real host's public page; do not retain their availability in
// recordings or failed-test artifacts. The probe logs only classifications.
export default defineRemoteConfig({
  testDir: "./journey",
  testMatch: "public-booking-readiness.spec.ts",
  baseURL: process.env.BOOKING_PROBE_BASE_URL ?? "https://compasscalendar.com",
  timeout: 90_000,
  expectTimeout: 30_000,
  use: { trace: "off", screenshot: "off", video: "off" },
  outputDir: "test-results/public-booking-readiness",
});
