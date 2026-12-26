import axe from "axe-core";
import type { Browser, Page } from "puppeteer-core";
import { expect, importFile, items, popupReady, test } from "./extension";

const HINT = "Firefox can only open files from a tab. Choose the button below once more to select yours.";

/** Opens the popup from the toolbar. The page can reach into it. */
async function openToolbarPopup(page: Page): Promise<void> {
  await page.evaluate(() => chrome.action.openPopup());
  await expect.poll(() => page.evaluate(() => {
    const [popup] = chrome.extension.getViews({ type: "popup" });
    return popup?.document.querySelector("#themes li") && !popup.document.body.classList.contains("loading");
  })).toBe(true);
}

const inToolbarPopup = (page: Page, selector: string) => page.evaluate((selector) =>
  chrome.extension.getViews({ type: "popup" })[0]!.document.querySelector<HTMLElement>(selector)!.click(), selector);
const popupsOpen = (page: Page) => page.evaluate(() => chrome.extension.getViews({ type: "popup" }).length);

/** Chooses the import button in the toolbar's popup, and returns the tab that opens. */
async function startImport(firefox: Browser, page: Page): Promise<Page> {
  const before = await firefox.pages();
  await inToolbarPopup(page, "#import");
  let opened: Page | undefined;
  await expect.poll(async () => (opened = (await firefox.pages()).find((other) => !before.includes(other)))).toBeTruthy();
  await popupReady(opened!);
  return opened!;
}

const focused = (page: Page) => page.evaluate(() => document.activeElement!.id);
const visibleHint = (page: Page) => page.evaluate(() => {
  const hint = document.querySelector<HTMLElement>("#import-hint");
  return hint?.checkVisibility() ? hint.textContent : null;
});

async function expectAccessible(page: Page): Promise<void> {
  await page.evaluate(axe.source);
  // The samples are in GitHub's colors, and hidden from screen readers.
  const violations = await page.evaluate(async () =>
    (await (window as unknown as { axe: typeof axe }).axe.run({ exclude: [".sample"] })).violations.map(({ id, nodes }) => `${id} ${nodes.map(({ html }) => html)}`));
  expect(violations).toEqual([]);
}

test("the popup in the toolbar has its full size, and moves an import to a tab", async ({ firefox, popup }) => {
  await openToolbarPopup(popup);
  expect(await popup.evaluate(() => {
    const [{ innerWidth, innerHeight, document }] = chrome.extension.getViews({ type: "popup" }) as [Window];
    const { scrollWidth, scrollHeight } = document.documentElement;
    return [innerWidth, innerHeight, scrollWidth, scrollHeight];
  })).toEqual([400, 440, 400, 440]);

  await inToolbarPopup(popup, "#icons-tab");
  expect(await popupsOpen(popup)).toBe(1);
  const tab = await startImport(firefox, popup);
  await expect.poll(() => popupsOpen(popup)).toBe(0);
  expect(await tab.$eval("[aria-selected=true]", ({ id }) => id)).toBe("icons-tab");
  await expect.poll(() => visibleHint(tab)).toBe(HINT);
  expect(await focused(tab)).toBe("import");
  expect(await tab.$eval("#import", (button) => document.getElementById(button.getAttribute("aria-describedby")!)!.textContent)).toBe(HINT);
  await expectAccessible(tab);
});

test("a tab opened for an import asks for the button until a file is chosen", async ({ firefox, popup }) => {
  await openToolbarPopup(popup);
  const tab = await startImport(firefox, popup);
  await expect.poll(() => visibleHint(tab)).toBe(HINT);
  // It is about the import button, which the fonts do not have.
  await tab.evaluate(() => document.getElementById("fonts-tab")!.click());
  expect(await visibleHint(tab)).toBeNull();
  await tab.evaluate(() => document.getElementById("themes-tab")!.click());
  expect(await visibleHint(tab)).toBe(HINT);

  // The button opens a file window this time, and not another tab.
  await tab.evaluate(() => {
    document.querySelector<HTMLInputElement>("#file")!.click = () => document.body.setAttribute("data-asked", "");
    document.getElementById("import")!.click();
  });
  expect(await tab.$eval("body", (body) => body.hasAttribute("data-asked"))).toBe(true);

  await importFile(tab, "dracula");
  for (const copy of [tab, popup]) await expect.poll(() => items(copy, "themes")).toHaveLength(3);
  expect(await visibleHint(tab)).toBeNull();
  expect(await tab.$eval("#import", (button) => button.hasAttribute("aria-describedby"))).toBe(false);
  // Loading the page again does not ask again.
  await tab.evaluate(() => document.body.classList.add("loading"));
  tab.reload().catch(() => {});
  await popupReady(tab);
  expect(await visibleHint(tab)).toBeNull();
});

test("choosing an item in the toolbar's popup opens no tab", async ({ firefox, popup }) => {
  await importFile(popup, "dracula");
  await expect.poll(() => items(popup, "themes")).toHaveLength(3);
  const { length } = await firefox.pages();
  await openToolbarPopup(popup);
  await inToolbarPopup(popup, "#theme-0");
  await expect.poll(() => items(popup, "themes")).toContain("[Dracula Theme, Dark]");
  await inToolbarPopup(popup, "#follow-system");
  await expect.poll(() => popup.$eval("#follow-system", (box) => (box as HTMLInputElement).checked)).toBe(true);
  expect(await popupsOpen(popup)).toBe(1);
  expect(await firefox.pages()).toHaveLength(length);
});
