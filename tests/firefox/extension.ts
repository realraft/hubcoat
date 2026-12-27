import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test as base } from "@playwright/test";
import { Browser as Kind, getInstalledBrowsers } from "@puppeteer/browsers";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import manifest from "../../src/browsers/firefox/manifest.json" with { type: "json" };
import { fakePage, fixtureFile, FONT_FILES } from "../browser/github";

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url));

/** Firefox gives each installation of an extension a random address, unless this setting has one. */
const ADDRESS = "5a2ae27c-6a5b-4c5e-9d1c-2f6f0f3f7a10";

/** Set HUBCOAT_FIREFOX to the path of another Firefox to test in that one. */
async function firefoxPath(): Promise<string> {
  if (process.env.HUBCOAT_FIREFOX) return process.env.HUBCOAT_FIREFOX;
  const installed = await getInstalledBrowsers({ cacheDir: path("node_modules/.cache/firefox") });
  const firefox = installed.find(({ browser }) => browser === Kind.FIREFOX);
  if (!firefox) throw new Error("There is no Firefox for the tests yet. Run `npm run firefox:download` once.");
  return firefox.executablePath;
}

async function launch(): Promise<Browser> {
  const browser = await puppeteer.launch({
    browser: "firefox",
    executablePath: await firefoxPath(),
    // Otherwise tests cannot open the extension's own pages.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" },
    extraPrefsFirefox: {
      "extensions.webextensions.uuids": JSON.stringify({ [manifest.browser_specific_settings.gecko.id]: ADDRESS }),
      "extensions.openPopupWithoutUserGesture.enabled": true,
    },
  });
  await browser.installExtension(path("dist-firefox"));
  return browser;
}

/** Waits until the page shows the saved settings. It cannot be asked while it is replaced by a new one. */
export async function popupReady(page: Page): Promise<void> {
  const ready = () => page.evaluate(() => document.querySelector("#themes li") !== null && !document.body.classList.contains("loading"));
  await expect.poll(() => ready().catch(() => false)).toBe(true);
}

/** Opens the popup as a page. */
export async function openPopup(browser: Browser): Promise<Page> {
  const page = await browser.newPage();
  // Firefox never reports that a page of an extension has loaded.
  page.goto(`moz-extension://${ADDRESS}/popup.html`).catch(() => {});
  await popupReady(page);
  return page;
}

/** Opens a stand-in for a page on GitHub. */
export async function openGitHub(browser: Browser, ...content: Parameters<typeof fakePage>): Promise<Page> {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", (request) => void request.respond({ contentType: "text/html", body: fakePage(...content) }));
  await page.goto("https://github.com/");
  return page;
}

/** Imports files, as if the user had chosen them. Firefox does not let tests set a file in a page of an extension. */
export async function importFiles(popup: Page, ...names: Parameters<typeof fixtureFile>[0][]): Promise<void> {
  await popup.evaluate((chosen) => {
    const files = new DataTransfer();
    for (const { name, data } of chosen) files.items.add(new File([Uint8Array.from(atob(data), (character) => character.charCodeAt(0))], name));
    const input = document.querySelector<HTMLInputElement>("#file")!;
    input.files = files.files;
    input.dispatchEvent(new Event("change"));
  }, names.map((name) => ({ name: `${name}.vsix`, data: fixtureFile(name).buffer.toString("base64") })));
}

/** Makes a font usable on a page as if it were installed, without installing it on the computer. */
export async function provideFont(page: Page, file: string, name: string): Promise<void> {
  const data = readFileSync(path(`tests/fixtures/${FONT_FILES[file]}`)).toString("base64");
  await page.evaluate(async (name, data) => {
    document.fonts.add(await new FontFace(name, Uint8Array.from(atob(data), (character) => character.charCodeAt(0))).load());
  }, name, data);
}

/** The labels of the items in a list, with the one in use in brackets. */
export const items = (popup: Page, list: string) => popup.$$eval(`#${list} li:not([hidden]) .use`, (buttons) =>
  buttons.map((button) => (button.ariaCurrent === "true" ? `[${button.ariaLabel}]` : button.ariaLabel)));

/** Clicks something once it is there. That also works in a tab in the background. */
export async function click(popup: Page, selector: string): Promise<void> {
  const target = await popup.waitForSelector(selector);
  await target!.evaluate((element) => (element as HTMLElement).click());
}

/** Chooses an item, and waits until the lists are drawn again. Another click at that moment would be lost. */
export async function choose(popup: Page, label: string): Promise<void> {
  await popup.$eval("#github-colors", (row) => row.setAttribute("data-old", ""));
  await click(popup, `button[aria-label="${label}"]`);
  await expect.poll(() => popup.$$eval("[data-old]", (rows) => rows.length)).toBe(0);
}

export const test = base.extend<{ firefox: Browser; popup: Page }>({
  firefox: async ({}, use) => {
    const browser = await launch();
    await use(browser);
    await browser.close();
  },
  popup: async ({ firefox }, use) => use(await openPopup(firefox)),
});

export const expect = test.expect;
