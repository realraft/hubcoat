import type { BrowserContext, Page } from "@playwright/test";
import { expect, openPopup, test } from "./extension";
import {
  appliedTheme, background, DRACULA_PAGE, fakeGitHub, fixtureFile, GITHUB_DARK, GITHUB_LIGHT, githubColors, HACK, LATTE_PAGE,
  listFonts, provideFont, setApplied, theme, themes,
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

test("follows the theme as soon as it changes, and GitHub without one", async ({ popup }) => {
  await popup.evaluate(() => chrome.storage.local.set({ githubMode: "dark" }));
  await popup.reload();
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_DARK);
  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await theme(popup, "Dracula Theme, Dark").click();
  await expect.poll(() => popupColor(popup)).toBe(DRACULA_PAGE);
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(6);

  await theme(popup, "Latte").click();
  await expect.poll(() => popupColor(popup)).toBe(LATTE_PAGE);
  expect(await popup.evaluate(() => {
    const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
    return [style("html").colorScheme, style("body").color, style("header").backgroundColor, style("#import").backgroundColor];
  })).toEqual(["light", "rgb(76, 79, 105)", "rgb(220, 224, 232)", "rgb(64, 160, 43)"]);

  await githubColors(popup).click();
  await expect.poll(() => popupColor(popup)).toBe(GITHUB_DARK);
});

test("opens in its final colors, without showing others first", async ({ context, popup }) => {
  await popup.emulateMedia({ colorScheme: "light" });
  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await theme(popup, "Dracula Theme, Dark").click();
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
  await githubColors(popup).click();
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
  await expect(popup.locator("#status")).toContainText("could not be read");
  await expect(popup.getByRole("button", { name: "Import themes…" })).toBeEnabled();
});

test("a code font only changes the names in the list, the examples and the sample, never the popup's text", async ({ popup }) => {
  const fontsOf = () => popup.evaluate(() =>
    [...document.querySelectorAll("body, body *:not(script)")]
      .filter((element) => !element.closest("#fonts .name, #installed, .check code, #sample"))
      .map((element) => getComputedStyle(element).fontFamily));
  const [text] = await fontsOf();
  expect(text).toMatch(/^"Mona Sans VF", .*"Segoe UI"/);

  await provideFont(popup);
  await listFonts(popup, [HACK]);
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  await popup.locator("#installed button").click();
  await expect(popup.locator("#font-0[aria-current=true]")).toBeVisible();
  expect(new Set(await fontsOf())).toEqual(new Set([text]));
  expect(await popup.locator("#font-0 .name").evaluate((name) => getComputedStyle(name).fontFamily)).toBe(`"${HACK}", ${text}`);
});

test("both main buttons react to the mouse", async ({ popup }) => {
  for (const [tab, name] of [["Themes", "Import themes…"], ["Code fonts", "Add font…"]] as const) {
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
  await popup.getByRole("button", { name: "Import themes…" }).click();
  await chooser;
});

test("a row can be clicked up to the place of the scrollbar, and its notes line up with the others", async ({ popup }) => {
  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  const { width, height } = (await popup.locator("#themes li").first().boundingBox())!;
  await popup.locator("#themes li").first().click({ position: { x: width - 14, y: height / 2 } });
  await expect(githubColors(popup)).toHaveAttribute("aria-current", "true");
  const ends = await popup.locator("#themes .note").evaluateAll((notes) => notes.map((note) => note.getBoundingClientRect().right));
  expect(new Set(ends).size).toBe(1);
});

test("a long name that is written from right to left loses its end, not its beginning", async ({ popup }) => {
  const name = "سمة داكنة طويلة ".repeat(12).trim();
  const content = JSON.stringify({ name, colors: { "editor.background": "#111111" } });
  await popup.locator("#file").setInputFiles({ name: "a.json", mimeType: "application/json", buffer: Buffer.from(content) });
  const label = popup.locator("#themes .name").last();
  await expect(label).toHaveText(name);
  // The first letter is at the right edge.
  const [letter, box] = await label.evaluate((element) => {
    const range = document.createRange();
    range.setStart(element.firstChild!, 0);
    range.setEnd(element.firstChild!, 1);
    return [range.getBoundingClientRect(), element.getBoundingClientRect()].map(({ left, right }) => ({ left, right }));
  });
  expect(letter!.right).toBeCloseTo(box!.right, 0);
  expect(letter!.left).toBeGreaterThan(box!.left);
});

test("keeps its size, and everything but the lists in place, whatever it shows", async ({ popup }) => {
  await popup.setViewportSize({ width: 400, height: 440 });
  await popup.emulateMedia({ colorScheme: "dark" });
  const longName = "A very long name ".repeat(12);
  const box = (selector: string) => popup.locator(selector).filter({ visible: true }).first().boundingBox();
  const start = { tabs: await box("[role=tablist]"), button: await box(".main-button") };
  const check = async () => {
    expect(await box("main")).toEqual({ x: 0, y: 0, width: 400, height: 440 });
    expect(await popup.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth])).toEqual([440, 400]);
    expect({ tabs: await box("[role=tablist]"), button: await box(".main-button") }).toEqual(start);
  };
  const rowWidth = () => popup.locator("ul:visible li").first().evaluate((row) => row.getBoundingClientRect().width);

  await check();
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  await check();
  const width = await rowWidth();
  await popup.getByRole("tab", { name: "File icons" }).click();
  await check();

  await popup.getByRole("tab", { name: "Themes" }).click();
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  await check();
  await popup.evaluate(async (name) => {
    const { state } = await chrome.storage.local.get<{ state: { themes: { id: string; name: string }[]; activeId: string; followSystem: boolean; iconPacks: object[]; iconPackId: string; fonts: string[]; font: { family: string } } }>("state");
    state.themes.push(...Array.from({ length: 16 }, (_, index) => ({ ...state.themes[0]!, id: `more-${index}`, name: `${index} ${name}` })));
    state.activeId = "more-15";
    // Adds a moon to its row.
    state.followSystem = true;
    state.iconPacks = Array.from({ length: 16 }, (_, index) => ({ id: `more-${index}`, name: `${index} ${name}`, preview: [null, null, null, null] }));
    state.iconPackId = "more-15";
    state.fonts = Array.from({ length: 16 }, (_, index) => `${index} ${name}`.slice(0, 100).trim());
    state.font = { ...state.font, family: state.fonts[15]! };
    await chrome.storage.local.set({ state });
  }, longName);
  await popup.reload();
  for (const [tab, note] of [["Themes", "Dark"], ["Code fonts", "Not installed"], ["File icons", undefined]] as const) {
    await popup.getByRole("tab", { name: tab }).click();
    await expect(popup.locator("ul:visible li")).toHaveCount(tab === "Themes" ? 21 : 17);
    await check();
    expect(await rowWidth()).toBe(width);
    const inUse = popup.locator("ul:visible li:has([aria-current=true])");
    for (const part of [...(note ? [inUse.locator(".note", { hasText: note })] : []), inUse.locator("button > span").first(), inUse.getByRole("button").last()]) await expect(part).toBeInViewport({ ratio: 1 });
    if (tab === "Themes") {
      await expect(inUse.getByRole("img", { name: "Used in dark mode", includeHidden: true })).toBeInViewport({ ratio: 1 });
      await expect(popup.locator("#follow-system")).toBeInViewport({ ratio: 1 });
    }
    expect(await inUse.locator(".name").evaluate((name) => name.scrollWidth > name.clientWidth)).toBe(true);
    const { width: iconWidth, height } = (await inUse.getByRole("button").last().boundingBox())!;
    expect(Math.min(iconWidth, height)).toBeGreaterThanOrEqual(24);
  }
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  expect(await box("main")).toEqual({ x: 0, y: 0, width: 400, height: 440 });
});
