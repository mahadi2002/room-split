import { defineConfig } from "@playwright/test";

/**
 * Which browser runs the tests. On Windows the installed Microsoft Edge is used, so no browser
 * download is needed; elsewhere (and in CI) Playwright's own Chromium. PW_CHANNEL overrides it:
 * "msedge", "chrome", or "chromium" for the bundled one.
 */
const wanted = process.env.PW_CHANNEL ?? (process.platform === "win32" ? "msedge" : "chromium");
export const channel = wanted === "chromium" ? undefined : wanted;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8798",
    channel,
    viewport: { width: 360, height: 780 },
    locale: "en-US",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node tests/e2e/serve.mjs",
    url: "http://127.0.0.1:8798/",
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
