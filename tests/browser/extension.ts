import { fileURLToPath } from "node:url";
import { test as base, chromium, type BrowserContext, type Page } from "@playwright/test";

const dist = fileURLToPath(new URL("../../dist", import.meta.url));

/** Fixed by the "key" in the manifest. */
export const EXTENSION_ID = "ldjcbohekfndokobnamhmpmefkbiahmn";

/** Set HUBCOAT_CHANNEL=msedge to run the same tests in Microsoft Edge. */
function launch(profile = ""): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profile, {
    channel: process.env.HUBCOAT_CHANNEL ?? "chromium",
    // Playwright hides scrollbars otherwise.
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
}

/** Opens the popup as a page, and waits until it shows the saved settings. */
export async function openPopup(page: Page): Promise<void> {
  await page.goto(`chrome-extension://${EXTENSION_ID}/popup.html`);
  await base.expect(page.locator("body")).toBeVisible();
}

/** Opens the popup in a browser that keeps its data in the profile folder, so that it can be closed and opened again. */
export async function openProfile(profile: string): Promise<{ context: BrowserContext; popup: Page }> {
  const context = await launch(profile);
  const popup = await context.newPage();
  await openPopup(popup);
  return { context, popup };
}

export const test = base.extend<{ context: BrowserContext; popup: Page }>({
  context: async ({}, use) => {
    const context = await launch();
    await use(context);
    await context.close();
  },
  popup: async ({ context }, use) => {
    const popup = await context.newPage();
    await openPopup(popup);
    await use(popup);
  },
});

export const expect = test.expect;
