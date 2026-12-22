import { defineRemoteConfig, FAILURE_ARTIFACTS } from "./remote-config.util";

// The shared spec blocks all third-party and non-read network requests when
// targeting production. Guest edits remain in isolated browser storage.
export default defineRemoteConfig({
  testDir: "./journey",
  testMatch: "staging-product-journey.spec.ts",
  baseURL: "https://compasscalendar.com",
  timeout: 90_000,
  expectTimeout: 30_000,
  use: FAILURE_ARTIFACTS,
  outputDir: "test-results/prod-product-journey",
});
