import axe from "axe-core";
import type { Browser, Page } from "puppeteer-core";
import { CASCADIA, HACK } from "../browser/github";
import { choose, click, expect, importFiles, items, openGitHub, popupReady, provideFont, test } from "./extension";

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

  expect(await tab.$eval("#file", (input) => (input as HTMLInputElement).multiple)).toBe(true);
  await importFiles(tab, "dracula", "material-icons");
  for (const copy of [tab, popup]) {
    await expect.poll(() => items(copy, "themes")).toHaveLength(3);
    await expect.poll(() => items(copy, "icon-packs")).toHaveLength(2);
  }
  expect(await visibleHint(tab)).toBeNull();
  expect(await tab.$eval("#import", (button) => button.hasAttribute("aria-describedby"))).toBe(false);
  // Loading the page again does not ask again.
  await tab.evaluate(() => document.body.classList.add("loading"));
  tab.reload().catch(() => {});
  await popupReady(tab);
  expect(await visibleHint(tab)).toBeNull();
});

test("closing the tab for an import leads back to the page it was started from", async ({ firefox, popup }) => {
  const active = () => popup.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]!.id);
  const page = await openGitHub(firefox);
  await openGitHub(firefox);
  await page.bringToFront();
  const github = await active();
  await openToolbarPopup(popup);
  const tab = await startImport(firefox, popup);
  await expect.poll(active).not.toBe(github);
  await tab.close();
  await expect.poll(active).toBe(github);
});

test("the tab for an import shows the item in use, although the hint makes the list shorter", async ({ firefox, popup }) => {
  await importFiles(popup, "catppuccin");
  await importFiles(popup, "dracula");
  await expect.poll(() => items(popup, "themes")).toHaveLength(7);
  for (const name of ["Catppuccin Mocha, Dark", "Dracula Theme, Dark", "Dracula Theme Soft, Dark"]) {
    await choose(popup, name);
    await expect.poll(() => items(popup, "themes")).toContain(`[${name}]`);
    await openToolbarPopup(popup);
    const tab = await startImport(firefox, popup);
    await expect.poll(() => visibleHint(tab)).toBe(HINT);
    expect(await tab.evaluate(() => {
      const [list, item] = ["#themes", "#themes [aria-current=true]"].map((selector) => document.querySelector(selector)!.getBoundingClientRect());
      return item!.top >= list!.top && item!.bottom <= list!.bottom;
    }), name).toBe(true);
    await tab.close();
  }
});

test("choosing an item in the toolbar's popup opens no tab", async ({ firefox, popup }) => {
  await importFiles(popup, "dracula");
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

test("Tab goes to the item in use in a list that scrolls, and then leaves the list", async ({ popup }) => {
  await importFiles(popup, "catppuccin");
  await importFiles(popup, "dracula");
  await expect.poll(() => items(popup, "themes")).toHaveLength(7);
  expect(await popup.$eval("#themes", (list) => list.scrollHeight > list.clientHeight)).toBe(true);
  await popup.evaluate(() => document.getElementById("themes-tab")!.focus());
  await popup.keyboard.press("Tab");
  expect(await focused(popup)).toBe("github-colors");
  await popup.keyboard.press("ArrowDown");
  expect(await focused(popup)).toBe("theme-0");
  await popup.keyboard.press("Tab");
  expect(await popup.evaluate(() => document.activeElement!.closest("#themes"))).toBeNull();
});

test.describe("adding a font", () => {
  const OWN = "Some Rare Font";
  const search = (popup: Page, text: string) => popup.$eval("#search", (input, text) => {
    (input as HTMLInputElement).value = text;
    input.dispatchEvent(new Event("input"));
  }, text);
  const offered = async (popup: Page) => (await items(popup, "installed")).filter((name) => [CASCADIA, HACK, OWN, OWN.toLowerCase(), "Rare Sans"].includes(name!));
  const note = (popup: Page) => popup.$eval("#installed-note", ({ textContent }) => textContent);
  const openPicker = async (popup: Page) => {
    await provideFont(popup, CASCADIA, CASCADIA);
    await provideFont(popup, HACK, OWN);
    await click(popup, "#fonts-tab");
    await click(popup, "#add-font");
  };

  test("offers well-known fonts, and uses the chosen one for code on GitHub", async ({ firefox, popup }) => {
    await openPicker(popup);
    await expect.poll(() => offered(popup)).toContain(CASCADIA);
    expect(await offered(popup)).not.toContain(OWN);
    expect(await popup.$eval("#picker-help", ({ textContent }) => textContent)).toContain("type the full name");
    await expectAccessible(popup);
    await choose(popup, CASCADIA);
    await expect.poll(() => items(popup, "fonts")).toContain(`[${CASCADIA}]`);
    const page = await openGitHub(firefox, "light", { body: '<div class="blob-code">a !== b</div>' });
    await expect.poll(() => page.$eval(".blob-code", (code) => getComputedStyle(code).fontFamily)).toMatch(/^"?Cascadia Code/);
    // The font has ligatures, so the popup offers them.
    expect(await popup.$eval("#ligatures", (box) => (box as HTMLInputElement).disabled)).toBe(false);
  });

  test("finds another font by its full name, in uppercase or lowercase, and offers it once", async ({ popup }) => {
    await openPicker(popup);
    await search(popup, "some rare");
    await expect.poll(() => note(popup)).toMatch(/^Type the font's full name\. If it is still not found/);
    await search(popup, OWN.toLowerCase());
    await expect.poll(() => offered(popup)).toEqual([OWN.toLowerCase()]);
    expect(await note(popup)).toBe("");
    await search(popup, OWN);
    await expect.poll(() => offered(popup)).toEqual([OWN]);
    await choose(popup, OWN);
    await expect.poll(() => items(popup, "fonts")).toContain(`[${OWN}]`);

    await click(popup, "#add-font");
    await search(popup, OWN.toLowerCase());
    await expect.poll(() => note(popup)).toBe("Already in your list.");
    expect(await offered(popup)).toEqual([]);
    await search(popup, "cascadia code");
    await expect.poll(() => offered(popup)).toEqual([CASCADIA]);
  });

  test("offers a font that is not fixed-width only when asked", async ({ popup }) => {
    await openPicker(popup);
    await popup.evaluate(async () => {
      document.fonts.add(await new FontFace("Rare Sans", "local(Arial), local('Liberation Sans'), local('DejaVu Sans')").load());
    });
    await search(popup, "Rare Sans");
    await expect.poll(() => note(popup)).toBe("No fixed-width font has this name. Turn off the option above to see others.");
    await click(popup, "#only-fixed-width");
    await expect.poll(() => offered(popup)).toEqual(["Rare Sans"]);
  });
});
