import { defineRemoteConfig, FAILURE_ARTIFACTS } from "./remote-config.util";

export default defineRemoteConfig({
  testDir: "./journey",
  testMatch: "staging-product-journey.spec.ts",
  timeout: 90_000,
  expectTimeout: 30_000,
  use: FAILURE_ARTIFACTS,
  outputDir: "test-results/staging-product-journey",
});
