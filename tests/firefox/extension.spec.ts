import type { Page } from "puppeteer-core";
import { DRACULA_PAGE, GITHUB_LIGHT, LATTE_PAGE } from "../browser/github";
import { choose, expect, importFiles, items, openGitHub, openPopup, popupReady, test } from "./extension";

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const PACK = "Material Icon Theme";
const FILE_LIST = `<table><tr id="folder-row-0"><td><div class="react-directory-filename-column">
  <svg class="octicon octicon-file" viewBox="0 0 16 16" width="16" height="16"><path d="M0 0h16v16H0z"></path></svg>
  <a title="index.ts" href="/owner/repo/blob/main/index.ts">index.ts</a></div></td></tr></table>`;
/** The start of the picture, and whether GitHub's own drawing is hidden. */
const shownIcon = (page: Page) => page.$eval("table svg", (svg) => [getComputedStyle(svg).backgroundImage.slice(0, 19), getComputedStyle(svg.firstElementChild!).display]);
const PACK_ICON = ['url("data:image/svg', "none"];

test("imports a theme, and shows its colors on GitHub from the first visible frame", async ({ firefox, popup }) => {
  await importFiles(popup, "dracula");
  await expect.poll(() => items(popup, "themes")).toEqual(["[Primer, GitHub default]", "Dracula Theme, Dark", "Dracula Theme Soft, Dark"]);
  await choose(popup, "Dracula Theme, Dark");
  const page = await openGitHub(firefox);
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  const visible = () => page.evaluate(() => (window as unknown as { frames_: { visible: boolean; page: string }[] }).frames_.filter((frame) => frame.visible));
  await expect.poll(async () => (await visible()).length).toBeGreaterThan(5);
  expect(new Set((await visible()).map((frame) => frame.page.trim()))).toEqual(new Set(["#282a36"]));
});

test("changes open pages at once, and returns to GitHub's own colors", async ({ firefox, popup }) => {
  const page = await openGitHub(firefox);
  expect(await background(page)).toBe(GITHUB_LIGHT);
  await importFiles(popup, "catppuccin");
  await choose(popup, "Catppuccin Latte, Light");
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  await expect.poll(() => items(popup, "themes")).toContain("[Catppuccin Latte, Light]");
  await choose(popup, "Primer, GitHub default");
  await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
});

test("a page has the current theme and icons when the user goes back to it", async ({ firefox, popup }) => {
  await importFiles(popup, "dracula");
  await choose(popup, "Dracula Theme, Dark");
  await importFiles(popup, "material-icons");
  await choose(popup, PACK);
  const page = await openGitHub(firefox, "light", { body: FILE_LIST });
  await expect.poll(() => shownIcon(page)).toEqual(PACK_ICON);
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  await page.evaluate(() => addEventListener("pageshow", ({ persisted }) => document.body.setAttribute("data-kept", String(persisted))));
  await page.goto("https://github.com/other");

  await choose(popup, "Primer, GitHub default");
  await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
  await choose(popup, "Octicons, GitHub default");
  await expect.poll(async () => (await shownIcon(page))[1]).not.toBe("none");
  await page.evaluate(() => void setTimeout(() => history.back()));
  await expect.poll(() => page.$eval("body", (body) => body.getAttribute("data-kept")).catch(() => null)).toBe("true");
  await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
  await expect.poll(async () => (await shownIcon(page))[1]).not.toBe("none");
});

test("changing the theme leaves the icons on the page alone", async ({ firefox, popup }) => {
  await importFiles(popup, "dracula");
  await importFiles(popup, "catppuccin");
  await importFiles(popup, "material-icons");
  await choose(popup, PACK);
  const page = await openGitHub(firefox, "light", { body: FILE_LIST });
  await expect.poll(() => shownIcon(page)).toEqual(PACK_ICON);
  await choose(popup, "Dracula Theme, Dark");
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  await page.evaluate(() => {
    new MutationObserver(() => document.body.setAttribute("data-changed", "")).observe(document.documentElement, { childList: true });
  });
  await choose(popup, "Catppuccin Latte, Light");
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  // Reading a pack again takes a moment.
  await new Promise((done) => setTimeout(done, 300));
  expect(await page.$eval("body", (body) => body.hasAttribute("data-changed"))).toBe(false);
});

test("imports an icon pack, and shows its icons on GitHub", async ({ firefox, popup }) => {
  await importFiles(popup, "material-icons");
  await expect.poll(() => items(popup, "icon-packs")).toEqual(["[Octicons, GitHub default]", PACK]);
  await choose(popup, PACK);
  const page = await openGitHub(firefox, "light", { body: FILE_LIST });
  await expect.poll(() => shownIcon(page)).toEqual(PACK_ICON);
});

test("keeps everything when the page is loaded again", async ({ popup }) => {
  await importFiles(popup, "dracula");
  await choose(popup, "Dracula Theme Soft, Dark");
  await importFiles(popup, "material-icons");
  await choose(popup, PACK);
  await expect.poll(() => popup.evaluate(async () => (await chrome.storage.local.get<{ iconPackId: string }>("iconPackId")).iconPackId)).toBeTruthy();
  await popup.evaluate(() => document.body.classList.add("loading"));
  popup.reload().catch(() => {});
  await popupReady(popup);
  expect(await items(popup, "themes")).toContain("[Dracula Theme Soft, Dark]");
  expect(await items(popup, "icon-packs")).toEqual(["Octicons, GitHub default", `[${PACK}]`]);
});

test("two open copies keep each other's changes, and show them", async ({ firefox, popup }) => {
  const other = await openPopup(firefox);
  await Promise.all([importFiles(popup, "dracula"), importFiles(other, "material-icons")]);
  for (const copy of [popup, other]) {
    await expect.poll(async () => [(await items(copy, "themes")).length, (await items(copy, "icon-packs")).length]).toEqual([3, 2]);
  }
});
