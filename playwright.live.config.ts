import { defineConfig } from "@playwright/test";

/** Opens real GitHub pages, so it is kept apart from the tests. Run it with `npm run check:live`. */
export default defineConfig({
  testDir: "tests/live",
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  // On GitHub Actions, a brief network problem should not raise an alarm.
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
});
