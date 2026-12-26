import type { Page } from "puppeteer-core";
import { DRACULA_PAGE, GITHUB_LIGHT, LATTE_PAGE } from "../browser/github";
import { choose, expect, importFile, items, openGitHub, openPopup, popupReady, test } from "./extension";

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const PACK = "Material Icon Theme";

test("imports a theme, and shows its colors on GitHub from the first visible frame", async ({ firefox, popup }) => {
  await importFile(popup, "dracula");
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
  await importFile(popup, "catppuccin");
  await choose(popup, "Catppuccin Latte, Light");
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  await expect.poll(() => items(popup, "themes")).toContain("[Catppuccin Latte, Light]");
  await choose(popup, "Primer, GitHub default");
  await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
});

test("imports an icon pack, and shows its icons on GitHub", async ({ firefox, popup }) => {
  await importFile(popup, "material-icons");
  await expect.poll(() => items(popup, "icon-packs")).toEqual(["[Octicons, GitHub default]", PACK]);
  await choose(popup, PACK);
  const icon = '<svg class="octicon octicon-file" viewBox="0 0 16 16" width="16" height="16"><path d="M0 0h16v16H0z"></path></svg>';
  const page = await openGitHub(firefox, "light", {
    body: `<table><tr id="folder-row-0"><td><div class="react-directory-filename-column">${icon}<a title="index.ts" href="/owner/repo/blob/main/index.ts">index.ts</a></div></td></tr></table>`,
  });
  await expect.poll(() => page.$eval("table svg", (svg) => [getComputedStyle(svg).backgroundImage.slice(0, 19), getComputedStyle(svg.firstElementChild!).display]))
    .toEqual(['url("data:image/svg', "none"]);
});

test("keeps everything when the page is loaded again", async ({ popup }) => {
  await importFile(popup, "dracula");
  await choose(popup, "Dracula Theme Soft, Dark");
  await importFile(popup, "material-icons");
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
  await Promise.all([importFile(popup, "dracula"), importFile(other, "material-icons")]);
  for (const copy of [popup, other]) {
    await expect.poll(async () => [(await items(copy, "themes")).length, (await items(copy, "icon-packs")).length]).toEqual([3, 2]);
  }
});
