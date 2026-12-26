import { defineConfig } from "@playwright/test";

/** Controls Firefox with Puppeteer, because Playwright cannot load extensions in it. Run it with `npm run test:firefox`. */
export default defineConfig({
  testDir: "tests/firefox",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 30_000,
  reporter: "list",
});
