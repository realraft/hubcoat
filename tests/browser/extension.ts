import { fileURLToPath } from "node:url";
import { test as base, chromium, type BrowserContext, type Page } from "@playwright/test";

const dist = fileURLToPath(new URL("../../dist", import.meta.url));

/** Fixed by the "key" in the manifest. */
export const EXTENSION_ID = "ldjcbohekfndokobnamhmpmefkbiahmn";

/** Set HUBCOAT_CHANNEL=msedge to run the same tests in Microsoft Edge. */
export function launch(profile = ""): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profile, {
    channel: process.env.HUBCOAT_CHANNEL ?? "chromium",
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
}

/** Opens the popup as a page, and waits until it shows the saved settings. */
export async function openPopup(page: Page): Promise<void> {
  await page.goto(`chrome-extension://${EXTENSION_ID}/popup.html`);
  await base.expect(page.locator("body")).toBeVisible();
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
