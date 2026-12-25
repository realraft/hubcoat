import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  // GitHub's computers for private repositories have two cores.
  workers: process.env.CI ? 2 : 4,
  timeout: 20_000,
  reporter: "list",
});
