import type { BrowserContext, Page } from "@playwright/test";
import { expect, openPopup, test } from "./extension";
import {
  appliedTheme, background, DRACULA_PAGE, fakeGitHub, fixtureFile, GITHUB_DARK, GITHUB_LIGHT, LATTE_PAGE, provideFont, setApplied, theme, themes,
} from "./github";

const SIGNED_IN = { head: '<meta name="user-login" content="someone">' };
const SIGNED_OUT = { head: '<meta name="user-login" content="">' };

const popupColor = (popup: Page) => background(popup, "html");
const savedMode = (popup: Page) =>
  popup.evaluate(async () => (await chrome.storage.local.get<{ githubMode?: string }>("githubMode")).githubMode);

async function visitGitHub(context: BrowserContext, ...options: [mode: string, page?: { head?: string; bodyClass?: string }]): Promise<Page> {
  await context.unrouteAll();
  await fakeGitHub(context, ...options);
  const page = await context.newPage();
  await page.goto("https://github.com/");
  return page;
}

/** Turning a theme on or off changes the mode of open pages, and this leaves time for a wrong one to be saved. */
const settle = (page: Page) => page.waitForTimeout(200);

test.describe("GitHub's own light or dark setting", () => {
  test("is saved from signed-in pages, also while a theme is active", async ({ context, popup }) => {
    const latte = await appliedTheme("catppuccin", "Catppuccin Latte");
    const page = await visitGitHub(context, "dark", SIGNED_IN);
    await expect.poll(() => savedMode(popup)).toBe("dark");

    await setApplied(popup, latte);
    await expect(page.locator("html")).toHaveAttribute("data-color-mode", "light");
    await settle(page);
    expect(await savedMode(popup)).toBe("dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-color-mode", "light");
    await settle(page);
    expect(await savedMode(popup)).toBe("dark");

    // The user changes the setting on GitHub while the theme covers it.
    await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "auto"));
    await expect.poll(() => savedMode(popup)).toBe("auto");
    await setApplied(popup, null);
    await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "light"));
    await expect.poll(() => savedMode(popup)).toBe("light");
  });

  test("is not taken from signed-out pages, or from pages that are always dark", async ({ context, popup }) => {
    for (const options of [SIGNED_OUT, {}, { ...SIGNED_IN, bodyClass: "logged-in marketing-stack" }]) {
      await settle(await visitGitHub(context, "dark", options));
      expect(await savedMode(popup)).toBeUndefined();
    }
  });

  test("is not written again when it has not changed", async ({ context, popup }) => {
    await popup.evaluate(() => {
      const writes: string[] = [];
      Object.assign(window, { writes });
      chrome.storage.local.onChanged.addListener((changes) => writes.push(...Object.keys(changes)));
    });
    const page = await visitGitHub(context, "dark", SIGNED_IN);
    await expect.poll(() => savedMode(popup)).toBe("dark");
    await page.reload();
    await settle(await visitGitHub(context, "dark", SIGNED_IN));
    expect(await popup.evaluate(() => (window as unknown as { writes: string[] }).writes)).toEqual(["githubMode"]);
  });
});

for (const [mode, system, color] of [
  ["dark", "light", GITHUB_DARK],
  ["light", "dark", GITHUB_LIGHT],
  ["auto", "light", GITHUB_LIGHT],
  ["auto", "dark", GITHUB_DARK],
  [undefined, "dark", GITHUB_DARK],
  [undefined, "light", GITHUB_LIGHT],
] as const) {
  test(`without a theme, the popup is right with GitHub ${mode ?? "not visited"} and a ${system} system`, async ({ popup }) => {
    await popup.emulateMedia({ colorScheme: system });
    if (mode) await popup.evaluate((githubMode) => chrome.storage.local.set({ githubMode }), mode);
    await popup.reload();
    await expect(popup.locator("body")).toBeVisible();
    expect(await popupColor(popup)).toBe(color);
  });
}

test("follows the theme as soon as it changes, and GitHub when it is turned off", async ({ popup }) => {
  await popup.evaluate(() => chrome.storage.local.set({ githubMode: "dark" }));
  await popup.reload();
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_DARK);
  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await expect.poll(() => popupColor(popup)).toBe(DRACULA_PAGE);
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(6);

  await theme(popup, "Latte").click();
  await expect.poll(() => popupColor(popup)).toBe(LATTE_PAGE);
  expect(await popup.evaluate(() => {
    const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
    return [style("html").colorScheme, style("body").color, style("#import").backgroundColor];
  })).toEqual(["light", "rgb(76, 79, 105)", "rgb(64, 160, 43)"]);

  await theme(popup, "Latte").click();
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_DARK);
});

test("opens in its final colors, without showing others first", async ({ context, popup }) => {
  await popup.emulateMedia({ colorScheme: "light" });
  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await expect.poll(() => popupColor(popup)).toBe(DRACULA_PAGE);
  await context.addInitScript(() => {
    const frames: { color: string; visible: boolean }[] = [];
    Object.assign(window, { frames_: frames });
    (function record() {
      const { documentElement, body } = document;
      if (body) frames.push({ color: getComputedStyle(documentElement).backgroundColor, visible: getComputedStyle(body).visibility === "visible" });
      if (frames.length < 20) requestAnimationFrame(record);
    })();
  });
  const frames = async (page: Page) => {
    const read = () => page.evaluate(() => (window as unknown as { frames_: { color: string; visible: boolean }[] }).frames_);
    await expect.poll(async () => (await read()).length).toBe(20);
    return read();
  };

  await popup.reload();
  expect(new Set((await frames(popup)).map(({ color }) => color))).toEqual(new Set([DRACULA_PAGE]));

  // When GitHub's setting changed since the last time, nothing is shown until that is known.
  await theme(popup, "Dracula Theme Dark").click();
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_LIGHT);
  await popup.evaluate(() => chrome.storage.local.set({ githubMode: "dark" }));
  await popup.reload();
  const visible = (await frames(popup)).filter((frame) => frame.visible);
  expect(new Set(visible.map(({ color }) => color))).toEqual(new Set([GITHUB_DARK]));
});

test("still opens and says so when the settings cannot be read", async ({ context }) => {
  await context.addInitScript(() => {
    if (globalThis.chrome?.storage) chrome.storage.local.get = () => Promise.reject(new Error("Broken"));
  });
  const popup = await context.newPage();
  await openPopup(popup);
  await expect(popup.getByRole("status")).toContainText("could not be read");
  await expect(popup.getByRole("button", { name: "Import theme…" })).toBeEnabled();
});

test("a code font only changes the names in the list, never the popup's text", async ({ popup }) => {
  const fontsOf = () => popup.evaluate(() =>
    [...document.querySelectorAll("body, body *:not(script)")]
      .filter((element) => !element.closest("#fonts .name, #installed"))
      .map((element) => getComputedStyle(element).fontFamily));
  const [text] = await fontsOf();
  expect(text).toMatch(/^"Mona Sans VF", .*"Segoe UI"/);

  await provideFont(popup);
  await popup.evaluate(() => {
    chrome.fontSettings.getFontList = async () => [{ fontId: "Hack Nerd Font Mono", displayName: "Hack Nerd Font Mono" }];
  });
  await popup.getByRole("tab", { name: "Font" }).click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  await popup.locator("#installed button").click();
  await expect(popup.locator("#fonts [aria-pressed=true]")).toBeVisible();
  expect(new Set(await fontsOf())).toEqual(new Set([text]));
  expect(await popup.locator("#fonts .name").evaluate((name) => getComputedStyle(name).fontFamily)).toBe(`"Hack Nerd Font Mono", ${text}`);
});

test("both main buttons react to the mouse", async ({ popup }) => {
  for (const [tab, name] of [["Themes", "Import theme…"], ["Font", "Add font…"]] as const) {
    await popup.getByRole("tab", { name: tab }).click();
    const button = popup.getByRole("button", { name });
    const look = () => button.evaluate((element) => getComputedStyle(element).backgroundColor);
    const before = await look();
    await button.hover();
    expect(await look(), name).not.toBe(before);
    await expect(button).toHaveCSS("cursor", "pointer");
  }
  await popup.getByRole("tab", { name: "Themes" }).click();
  const chooser = popup.waitForEvent("filechooser");
  await popup.getByRole("button", { name: "Import theme…" }).click();
  await chooser;
});
