import type { Page } from "@playwright/test";
import { expect, openPopup, test } from "./extension";
import { background, DRACULA_PAGE, expectInUse, fakeGitHub, fixtureFile, githubColors, GITHUB_DARK, GITHUB_LIGHT, LATTE_PAGE, theme, themes, untilRedrawn } from "./github";

const MOCHA_PAGE = "rgb(30, 30, 46)";
const setting = (popup: Page) => popup.getByRole("checkbox", { name: "Switch with my system's light and dark mode" });
/** The name of the theme with a sun or a moon. */
const markedFor = (popup: Page, mode: "light" | "dark") => popup.locator("#themes .use", { has: popup.getByRole("img", { name: `Used in ${mode} mode`, includeHidden: true }) }).locator(".name");
const popupColor = (popup: Page) => background(popup, "html");

/** A light and a dark theme were chosen before, and the dark one is in use. */
test.beforeEach(async ({ popup }) => {
  await popup.emulateMedia({ colorScheme: "dark" });
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  for (const name of ["Catppuccin Latte", "Catppuccin Mocha"]) {
    await untilRedrawn(popup, () => theme(popup, name).click());
    await expectInUse(theme(popup, name));
  }
});

test("chooses a theme for each mode, and marks them", async ({ context, popup }) => {
  await fakeGitHub(context);
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("https://github.com/owner/repo");
  await expect(popup.getByRole("img", { name: /^Used in/, includeHidden: true })).toHaveCount(0);

  // The light theme that was chosen last is already there.
  await setting(popup).check();
  await expect(markedFor(popup, "light")).toHaveText("Catppuccin Latte");
  await expect(markedFor(popup, "dark")).toHaveText("Catppuccin Mocha");
  await expectInUse(theme(popup, "Catppuccin Mocha"));
  await expect.poll(() => background(page)).toBe(MOCHA_PAGE);

  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await theme(popup, "Dracula Theme").first().click();
  await expect(markedFor(popup, "dark")).toHaveText("Dracula Theme");
  await expect(markedFor(popup, "light")).toHaveText("Catppuccin Latte");
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);

  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
});

test("the popup changes with the system, and a theme for the other mode is only marked", async ({ popup }) => {
  await setting(popup).check();
  await expect.poll(() => popupColor(popup)).toBe(MOCHA_PAGE);
  await popup.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => popupColor(popup)).toBe(LATTE_PAGE);
  await expectInUse(theme(popup, "Catppuccin Latte"));

  // Also not for a moment.
  await popup.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => seen.push(document.querySelector("#themes [aria-current=true] .name")!.textContent)).observe(document.querySelector("#themes")!, { subtree: true, childList: true, attributes: true });
  });
  await theme(popup, "Catppuccin Frappé").click();
  await expect(markedFor(popup, "dark")).toHaveText("Catppuccin Frappé");
  await expectInUse(theme(popup, "Catppuccin Latte"));
  expect(await popupColor(popup)).toBe(LATTE_PAGE);
  expect(new Set(await popup.evaluate(() => (window as unknown as { seen: string[] }).seen))).toEqual(new Set(["Catppuccin Latte"]));

  // What shows now stays, in both modes.
  await setting(popup).uncheck();
  await expect(popup.getByRole("img", { name: /^Used in/, includeHidden: true })).toHaveCount(0);
  await popup.emulateMedia({ colorScheme: "dark" });
  await expectInUse(theme(popup, "Catppuccin Latte"));
  expect(await popupColor(popup)).toBe(LATTE_PAGE);
});

test("turning it on scrolls to the theme that is in use then", async ({ popup }) => {
  const [first, last] = ["A dark theme", "Z light theme"];
  await popup.evaluate(([first, last]) => {
    const theme = (name: string, type: string) => ({ id: name, name, type, colors: { "editor.background": type === "light" ? "#ffffff" : "#111111" }, tokenRules: [] });
    const others = Array.from({ length: 20 }, (_, index) => theme(`Theme ${index}`, "dark"));
    return chrome.storage.local.set({ state: { themes: [theme(first!, "dark"), ...others, theme(last!, "light")], activeId: first, darkId: first, lightId: last } });
  }, [first, last]);
  await popup.emulateMedia({ colorScheme: "light" });
  await popup.reload();
  await expect(theme(popup, first!)).toBeInViewport();
  await setting(popup).check();
  await expectInUse(theme(popup, last!));
  await expect(theme(popup, last!)).toBeInViewport({ ratio: 1 });
});

test("Primer is for both modes, and the setting is grayed out without a theme", async ({ popup }) => {
  await setting(popup).check();
  await popup.getByRole("button", { name: "Remove Catppuccin Latte" }).click();
  await expect(markedFor(popup, "light")).toHaveCount(0);
  await popup.emulateMedia({ colorScheme: "light" });
  await expectInUse(githubColors(popup));
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_LIGHT);
  await expect(markedFor(popup, "dark")).toHaveCount(1);

  // It is in use already, but only in this mode.
  await githubColors(popup).click();
  await expect(markedFor(popup, "dark")).toHaveCount(0);
  await expect(setting(popup)).toBeEnabled();
  await expect(setting(popup)).toBeChecked();
  await popup.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_DARK);
  await expectInUse(githubColors(popup));

  await theme(popup, "Catppuccin Mocha").click();
  await expect(setting(popup)).toBeEnabled();
  await expect(markedFor(popup, "dark")).toHaveText("Catppuccin Mocha");

  // It can always be turned off, but turning it on would do nothing without a theme.
  await githubColors(popup).click();
  await setting(popup).uncheck();
  await expect(setting(popup)).toBeDisabled();
  await expect(setting(popup)).not.toBeChecked();
});

test("opens in the colors for the current mode, without showing the others first", async ({ context, popup }) => {
  await setting(popup).check();
  await expect(markedFor(popup, "light")).toHaveCount(1);
  await context.addInitScript(() => {
    // The saved themes come late, as on a slow computer. Otherwise they can be there before anything is drawn.
    const { local } = chrome.storage;
    const get = local.get.bind(local) as (key: string) => Promise<object>;
    Object.assign(local, { get: async (key: string) => (await new Promise((done) => setTimeout(done, 100)), get(key)) });
    const colors: string[] = [];
    Object.assign(window, { colors });
    (function record() {
      if (document.body) colors.push(getComputedStyle(document.documentElement).backgroundColor);
      if (colors.length < 20) requestAnimationFrame(record);
    })();
  });
  for (const [colorScheme, color] of [["light", LATTE_PAGE], ["dark", MOCHA_PAGE]] as const) {
    const next = await context.newPage();
    await next.emulateMedia({ colorScheme });
    await openPopup(next);
    const colors = () => next.evaluate(() => (window as unknown as { colors: string[] }).colors);
    await expect.poll(async () => (await colors()).length).toBe(20);
    expect(new Set(await colors())).toEqual(new Set([color]));
    await expect(setting(next)).toBeChecked();
    await next.close();
  }
});

test("can be used with only the keyboard, and says which theme is for which mode", async ({ popup }) => {
  await popup.getByRole("tab", { name: "Themes" }).focus();
  // Past the list.
  for (let presses = 0; presses < 2; presses++) await popup.keyboard.press("Tab");
  await expect(setting(popup)).toBeFocused();
  await popup.keyboard.press("Space");
  await expect(markedFor(popup, "light")).toHaveText("Catppuccin Latte");
  await expect(setting(popup)).toBeFocused();
  await expect(popup.getByRole("button", { name: /^Catppuccin Latte, Used in light mode, Light$/ })).toHaveCount(1);

  await popup.getByRole("button", { name: /^Catppuccin Macchiato/ }).focus();
  await popup.keyboard.press("Enter");
  await expect(markedFor(popup, "dark")).toHaveText("Catppuccin Macchiato");
  await expect(theme(popup, "Catppuccin Macchiato")).toBeFocused();
});
