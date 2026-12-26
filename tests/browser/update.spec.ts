import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./extension";
import { background, fakeGitHub, fixtureFile, LATTE_PAGE, theme } from "./github";

const OLD_PAGE = "rgb(1, 2, 3)";

/** Uses a theme, and saves other styles for it, as if an earlier version had made them. */
async function useOldStyles(popup: Page): Promise<void> {
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await expect.poll(() => popup.evaluate(async () => JSON.stringify((await chrome.storage.local.get("applied")).applied))).toContain('"type":"light"');
  await popup.evaluate((page) =>
    chrome.storage.local.set({ applied: { css: `:root { --bgColor-default: ${page} !important; }`, type: "light", version: 1 } }), OLD_PAGE);
}

/** As for everyone who loaded hubcoat unpacked. Without it, Chromium turns the extension off when it reloads. */
async function useDeveloperMode(context: BrowserContext): Promise<void> {
  const page = await context.newPage();
  await page.goto("chrome://extensions");
  await page.evaluate(() => (chrome as any).developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
  await page.close();
}

/** Loads GitHub again and again, because the page does not wait for the new styles. */
async function expectPage(context: BrowserContext, color: string): Promise<void> {
  const page = await context.newPage();
  await expect.poll(async () => {
    await page.goto("https://github.com/owner/repo");
    return background(page);
  }).toBe(color);
  await page.close();
}

test("GitHub has the new version's styles after an update, without opening the popup", async ({ context, popup }) => {
  await fakeGitHub(context);
  await useDeveloperMode(context);
  await useOldStyles(popup);
  await expectPage(context, OLD_PAGE);
  // Closes the popup too.
  await popup.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await expectPage(context, LATTE_PAGE);
});
