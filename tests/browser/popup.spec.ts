import type { Locator, Page } from "@playwright/test";
import { expect, EXTENSION_ID, openProfile, test } from "./extension";
import {
  background, DRACULA_PAGE, expectInUse, fakeGitHub, fixtureFile, GITHUB_DARK, GITHUB_LIGHT, githubColors, LATTE_PAGE, status, theme, themes, untilRedrawn,
} from "./github";

const file = (popup: Page) => popup.locator("#file");
const importButton = (popup: Page) => popup.getByRole("button", { name: "Import themes…" });
const json = (name: string, content: unknown) => ({
  name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(content)),
});

test("explains what to do before anything is imported", async ({ popup }) => {
  await expect(popup.getByText(/Import a VS Code theme.*Download VSIX/)).toBeVisible();
  await expect(themes(popup)).toHaveCount(0);
  await expectInUse(githubColors(popup));
  await expect(importButton(popup)).toBeEnabled();
  await expect(status(popup)).toBeEmpty();
});

test("imports a package, and lists its themes, without using one", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(popup.locator("#themes li")).toHaveText([/GitHub default/, /Frappé.*Dark/, /Latte.*Light/, /Macchiato.*Dark/, /Mocha.*Dark/]);
  await expect(importButton(popup)).toBeEnabled();
  await expect(status(popup)).toBeEmpty();
  await expectInUse(githubColors(popup));
  await expect(popup.getByText(/Import a VS Code theme/)).toBeHidden();
});

test("previews the colors of every theme, including ones saved before previews existed", async ({ popup }) => {
  const previews = popup.locator(".preview:not(.github)");
  const colors = () => previews.evaluateAll((tiles) =>
    tiles.map((tile) => [tile, ...tile.children].map((element) => getComputedStyle(element).backgroundColor)));

  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(previews).toHaveCount(4);
  const imported = await colors();
  expect(imported[3]).toEqual(["rgb(30, 30, 46)", "rgb(205, 214, 244)", "rgb(137, 180, 250)", "rgb(166, 227, 161)", "rgb(243, 139, 168)"]);
  expect(imported[1]![0]).toBe(LATTE_PAGE);
  expect(new Set(imported.map(String)).size).toBe(4);
  // Catppuccin Latte's menu bar.
  await expect(previews.nth(1)).toHaveCSS("background-image", /^linear-gradient\(rgb\(220, 224, 232\) /);

  const saved = await popup.evaluate(() => chrome.storage.local.get());
  expect(JSON.stringify(saved)).not.toContain("preview");
  await popup.reload();
  await expect(previews).toHaveCount(4);
  expect(await colors()).toEqual(imported);
});

test("GitHub's own colors are listed once, first, and previewed as the user's GitHub looks", async ({ popup }) => {
  const tile = popup.locator(".preview.github");
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await expect.poll(() => background(popup, "html")).toBe(LATTE_PAGE);
  await expect(popup.locator("#themes li").first()).toHaveText("Primer GitHub default");
  await expect(popup.locator("#themes li").filter({ hasText: "GitHub default" })).toHaveCount(1);
  await expect(popup.locator("#themes li").first().getByRole("button")).toHaveCount(1);

  const menuBars = { [GITHUB_LIGHT]: "rgb(246, 248, 250)", [GITHUB_DARK]: "rgb(1, 4, 9)" };
  for (const [mode, colorScheme, color] of [
    // Not signed in to GitHub yet.
    [undefined, "light", GITHUB_LIGHT],
    [undefined, "dark", GITHUB_DARK],
    ["light", "dark", GITHUB_LIGHT],
    ["dark", "light", GITHUB_DARK],
    ["auto", "dark", GITHUB_DARK],
  ] as const) {
    await popup.emulateMedia({ colorScheme });
    if (mode) await popup.evaluate((githubMode) => chrome.storage.local.set({ githubMode }), mode);
    await popup.reload();
    await expect(tile, `GitHub ${mode}, system ${colorScheme}`).toHaveCSS("background-color", color);
    expect(await tile.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain(menuBars[color]);
    expect(await background(popup, "html")).toBe(LATTE_PAGE);
  }
});

test("imports, switches and removes themes on an open GitHub page, and returns to GitHub's colors", async ({ context, popup }) => {
  await fakeGitHub(context);
  const page = await context.newPage();
  await page.goto("https://github.com/");
  // Playwright is slow to click in tabs that are in the background.
  await popup.bringToFront();
  const shows = (color: string) => expect.poll(() => background(page)).toBe(color);

  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  await expectInUse(githubColors(popup));
  // Time for a wrong change to arrive.
  await page.waitForTimeout(150);
  expect(await background(page)).toBe(GITHUB_LIGHT);
  await theme(popup, "Dracula Theme, Dark").click();
  await shows(DRACULA_PAGE);
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(6);
  await expectInUse(theme(popup, "Dracula Theme, Dark"));
  await shows(DRACULA_PAGE);

  await theme(popup, "Latte").click();
  await shows(LATTE_PAGE);

  await githubColors(popup).click();
  await shows(GITHUB_LIGHT);
  await expect(status(popup)).toBeEmpty();
  await expectInUse(githubColors(popup));
  await expect(themes(popup)).toHaveCount(6);
  await theme(popup, "Latte").click();
  await shows(LATTE_PAGE);

  await popup.getByRole("button", { name: "Remove Catppuccin Mocha" }).click();
  await expect(themes(popup)).toHaveCount(5);
  await shows(LATTE_PAGE);
  await popup.getByRole("button", { name: "Remove Catppuccin Latte" }).click();
  await expect(themes(popup)).toHaveCount(4);
  await expect(status(popup)).toBeEmpty();
  await expectInUse(githubColors(popup));
  await shows(GITHUB_LIGHT);
});

test("clicking twice is the same as clicking once, without flickering", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Mocha").click();
  await expectInUse(theme(popup, "Mocha"));
  const seen = await popup.evaluate(async () => {
    const latte = () => document.querySelector<HTMLButtonElement>("#theme-1")!;
    latte().click();
    latte().click();
    const states: (string | undefined)[] = [];
    for (let i = 0; i < 40; i++) {
      states.push(document.querySelector("[aria-current=true]")?.id);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return states;
  });
  expect(new Set(seen)).toEqual(new Set(["theme-1"]));
  await expect.poll(() => popup.evaluate(async () => (await chrome.storage.local.get<{ state: { activeId: string } }>("state")).state.activeId)).toContain("latte");
  await popup.reload();
  await expect(themes(popup)).toHaveCount(4);
  await expectInUse(theme(popup, "Latte"));
});

test("sorts themes by name, whatever order they were imported in", async ({ popup }) => {
  for (const name of ["Theme 10", "zebra", "Theme 9", "Ábaco"]) {
    await file(popup).setInputFiles(json(`${name}.json`, { name, colors: { "editor.background": "#ffffff" } }));
    await expect(theme(popup, name)).toBeVisible();
  }
  await expect(popup.locator("#themes li").locator(".name")).toHaveText(["Primer", "Ábaco", "Theme 9", "Theme 10", "zebra"]);
  await expectInUse(githubColors(popup));
});

test("importing the same package again updates it without duplicates", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(theme(popup, "Latte")).toBeFocused();
  await expect(themes(popup)).toHaveCount(4);
  await expectInUse(theme(popup, "Latte"));
});

test("reports skipped values, unusable files and unsupported types", async ({ popup }) => {
  const colors = { "editor.background": "#ffffff", a: "", b: "red" };
  await file(popup).setInputFiles(json("Mine.json", { colors }));
  await expect(status(popup)).toHaveText("Mine: 2 unusable values were skipped.");
  await expect(theme(popup, "Mine")).toBeVisible();

  await file(popup).setInputFiles(json("settings.json", { version: 1 }));
  await expect(status(popup)).toContainText("not a color theme");
  await file(popup).setInputFiles({ name: "theme.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(status(popup)).toContainText("Choose a .vsix or .json file");
  await expect(themes(popup)).toHaveCount(1);
});

test("imports several files at once, whatever they are, and names the ones that cannot be used", async ({ popup }) => {
  const mine = (name: string) => json(`${name}.json`, { name, colors: { "editor.background": "#ffffff" } });
  await file(popup).setInputFiles([fixtureFile("dracula"), mine("A first"), mine("Zebra")]);
  await expect(themes(popup)).toHaveCount(4);
  await expect(importButton(popup)).toBeEnabled();
  await expect(theme(popup, "A first")).toBeFocused();
  await expectInUse(githubColors(popup));
  await expect(status(popup)).toBeEmpty();
  await expect(file(popup)).toHaveValue("");

  await file(popup).setInputFiles([
    json("settings.json", { version: 1 }),
    json("Mine.json", { colors: { "editor.background": "#ffffff", a: "" } }),
    { name: "theme.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
    fixtureFile("catppuccin"),
  ]);
  await expect(themes(popup)).toHaveCount(9);
  await expect(status(popup).locator("p")).toHaveText([
    /^settings\.json: .*not a color theme/,
    "Mine: 1 unusable value was skipped.",
    /^theme\.txt: This file type is not supported/,
  ]);
  await expect(theme(popup, "Catppuccin Frappé")).toBeFocused();
});

test("the same file can be chosen again after an import", async ({ popup }) => {
  // The browser only reports a file that is not the one it already has.
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  await expect(file(popup)).toHaveValue("");
});

test("the theme clicked last stays marked while an earlier one is still being saved", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  const seen = await popup.evaluate(async () => {
    const inUse = () => document.querySelector("#themes [aria-current=true] .name")!.textContent;
    const names: string[] = [];
    new MutationObserver(() => names.push(inUse())).observe(document.getElementById("themes")!, { childList: true, subtree: true, attributeFilter: ["aria-current"] });
    for (const row of [1, 2, 3]) document.querySelectorAll<HTMLElement>("#themes .use")[row]!.click();
    await new Promise((done) => setTimeout(done, 500));
    return [...new Set(names)];
  });
  expect(seen).toEqual(["Catppuccin Macchiato"]);
});

test("opening the popup renews styles saved by an older version", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  await untilRedrawn(popup, () => theme(popup, "Dracula Theme, Dark").click());
  const css = () => popup.evaluate(async () => (await chrome.storage.local.get<{ applied: { css: string } }>("applied")).applied.css);
  await expect.poll(css).toContain("--bgColor-default");
  await popup.evaluate(() => chrome.storage.local.set({ applied: { css: "old", type: "dark" } }));
  await popup.reload();
  await expect.poll(css).toContain("--bgColor-default");
});

test("the import button gets its name back when two imports overlap", async ({ popup }) => {
  await popup.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#file")!;
    for (const name of ["One", "Two"]) {
      const files = new DataTransfer();
      files.items.add(new File([JSON.stringify({ name, colors: { "editor.background": "#ffffff" } })], `${name}.json`));
      input.files = files.files;
      input.dispatchEvent(new Event("change"));
    }
  });
  await expect(themes(popup)).toHaveCount(2);
  await expect(importButton(popup)).toBeEnabled();
  await expect(importButton(popup)).toHaveText("Import themes…");
});

test("says that a file could not be read, and not that it could not be saved", async ({ popup }) => {
  await file(popup).setInputFiles({ name: "deep.json", mimeType: "application/json", buffer: Buffer.from("[".repeat(1_000_000)) });
  await expect(status(popup)).toHaveText("This file could not be read.");
  await expect(importButton(popup)).toBeEnabled();
});

test("an import shows the new themes and no text, and nothing else moves", async ({ popup }) => {
  const add = (names: string[]) => popup.evaluate(async (names) => {
    const { state } = await chrome.storage.local.get<{ state: { themes: { id: string; name: string }[] } }>("state");
    state.themes.push(...names.map((name) => ({ ...state.themes[0]!, id: name, name })));
    await chrome.storage.local.set({ state });
  }, names);
  await popup.setViewportSize({ width: 400, height: 440 });
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  await untilRedrawn(popup, () => theme(popup, "Dracula Theme, Dark").click());
  await expectInUse(theme(popup, "Dracula Theme, Dark"));
  await add(Array.from({ length: 12 }, (_, index) => `A theme ${index}`));
  await popup.reload();
  await expect(theme(popup, "Dracula Theme, Dark")).toBeInViewport({ ratio: 1 });

  // Notes everything that is ever shown, however briefly.
  await popup.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const note = () => {
      seen.add(`list ${document.getElementById("themes")!.getBoundingClientRect().height}`);
      seen.add(`text ${document.getElementById("status")!.textContent}`);
    };
    note();
    new MutationObserver(note).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await file(popup).setInputFiles(json("Zebra.json", { name: "Zebra", colors: { "editor.background": "#ffffff" } }));
  await expect(theme(popup, "Zebra")).toBeInViewport({ ratio: 1 });
  await file(popup).setInputFiles(json("A first.json", { name: "A first", colors: { "editor.background": "#ffffff" } }));
  await expect(theme(popup, "A first")).toBeInViewport({ ratio: 1 });
  await expect(theme(popup, "A first")).toBeFocused();
  await expectInUse(theme(popup, "Dracula Theme, Dark"));
  expect(await popup.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toHaveLength(2);
});

test("a warning sign beside the title shows what went wrong, and moves nothing", async ({ popup }) => {
  await popup.setViewportSize({ width: 400, height: 440 });
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(6);
  const boxes = () => Promise.all(["h1", "[role=tablist]", "#themes", "#import"].map((selector) => popup.locator(selector).first().boundingBox()));
  const before = await boxes();
  const sign = popup.getByRole("button", { name: "Warning" });
  await expect(sign).toHaveCount(0);
  const fail = async () => {
    await file(popup).setInputFiles(json("settings.json", { version: 1 }));
    await expect(sign).toHaveAccessibleDescription(/not a color theme/);
    expect(await boxes()).toEqual(before);
  };
  const time = (name = "expire") => sign.evaluate((element, name) => element.getAnimations({ subtree: true }).find((animation) => (animation as CSSAnimation).animationName === name)!.currentTime as number, name);

  // The text only shows while the mouse or the focus is there, and the time stands still meanwhile.
  await fail();
  await expect(status(popup)).toHaveCSS("opacity", "0");
  await sign.hover();
  await expect(status(popup)).toHaveCSS("opacity", "1");
  await status(popup).hover();
  await expect(status(popup)).toHaveCSS("opacity", "1");
  const paused = await time();
  const pulse = await time("pulse");
  await popup.waitForTimeout(300);
  expect(await time()).toBe(paused);
  expect(await time("pulse")).toBeGreaterThan(pulse);
  // A click does nothing.
  await sign.click();
  await expect(importButton(popup)).toBeFocused();
  await popup.mouse.move(200, 430);
  await expect(status(popup)).toHaveCSS("opacity", "0");
  await expect.poll(() => time()).toBeGreaterThan(paused);
  await sign.focus();
  await expect(status(popup)).toHaveCSS("opacity", "1");
  await importButton(popup).focus();

  // It goes away by itself. A new message gets the full time again.
  await sign.evaluate((element) => element.getAnimations().forEach((animation) => { animation.currentTime = 9_000; }));
  await fail();
  expect(await time()).toBeLessThan(9_000);
  await sign.evaluate((element) => element.getAnimations().forEach((animation) => { animation.currentTime = 9_900; }));
  await expect(sign).toHaveCount(0);
  await expect(status(popup)).toBeEmpty();

  // So does it when something else is done.
  await fail();
  await theme(popup, "Frappé").click();
  await expect(sign).toHaveCount(0);
  await fail();
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  await expect(sign).toHaveCount(0);

  // A long report scrolls inside its box.
  await popup.getByRole("tab", { name: "Themes" }).click();
  const name = "A long name ".repeat(60).trim();
  await file(popup).setInputFiles(json("Long.json", { name, colors: { "editor.background": "#ffffff", a: "red" } }));
  await sign.hover();
  await expect(status(popup)).toContainText("1 unusable value was skipped");
  await expect(status(popup)).toBeInViewport({ ratio: 1 });
  // Scrollbars always take their place, unlike the system's own, and the one of a list is beside its rows.
  const scrollbar = (scroller: Locator) => scroller.evaluate((element: HTMLElement) => element.offsetWidth - element.clientWidth - 2 * element.clientLeft);
  expect(await scrollbar(status(popup))).toBe(12);
  expect(await scrollbar(popup.locator("#themes"))).toBe(12);
  const [list, row] = await Promise.all([popup.locator("#themes"), popup.locator("#themes li").first()].map((part) => part.boundingBox()));
  expect(row!.x + row!.width).toBeLessThan(list!.x + list!.width - 12);
});

test("says so when a theme cannot be saved, and keeps the library", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  await popup.evaluate(() => {
    chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded"));
  });
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("could not be saved");
  await popup.reload();
  await expect(themes(popup)).toHaveCount(2);
});

test("shows theme names as plain text", async ({ popup }) => {
  const name = `<img src=x onerror="document.title='broken'">`;
  await file(popup).setInputFiles(json("x.json", { name, colors: { "editor.background": "#ffffff" } }));
  await expect(themes(popup)).toContainText(name);
  await expect(popup).toHaveTitle("hubcoat");
});

test("makes no network requests", async ({ context, popup }) => {
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  await popup.reload();
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await expectInUse(theme(popup, "Latte"));
  expect(requests.filter((url) => !url.startsWith(`chrome-extension://${EXTENSION_ID}/`))).toEqual([]);
});

test("can be used with only the keyboard", async ({ popup }) => {
  const press = (key: string) => popup.keyboard.press(key);
  const focused = () => popup.evaluate(() => {
    const active = document.activeElement!;
    return active.getAttribute("aria-label") ?? active.textContent;
  });

  // Set up well before the key press, because Playwright needs a moment to start intercepting.
  popup.on("filechooser", (chooser) => chooser.setFiles(fixtureFile("dracula")));

  await press("Tab");
  expect(await focused()).toBe("Themes");
  await press("Tab");
  expect(await focused()).toBe("Primer, GitHub default");
  await press("Tab");
  expect(await focused()).toBe("Import themes…");
  await press("Enter");
  await expect.poll(focused).toBe("Dracula Theme, Dark");
  await untilRedrawn(popup, () => press("Enter"));
  await expectInUse(theme(popup, "Dracula Theme, Dark"));
  await expect.poll(focused).toBe("Dracula Theme, Dark");

  await press("Tab");
  await expect(popup.locator("#follow-system")).toBeFocused();
  await press("Shift+Tab");
  expect(await focused()).toBe("Dracula Theme, Dark");
  await press("ArrowDown");
  expect(await focused()).toBe("Dracula Theme Soft, Dark");
  await untilRedrawn(popup, () => press("Enter"));
  await expectInUse(theme(popup, "Soft"));
  await expect.poll(focused).toBe("Dracula Theme Soft, Dark");

  await press("ArrowRight");
  expect(await focused()).toBe("Remove Dracula Theme Soft");
  await press("Enter");
  await expect(themes(popup)).toHaveCount(1);
  await expect.poll(focused).toBe("Remove Dracula Theme");

  // The setting is grayed out again, because no theme is chosen.
  await press("Tab");
  expect(await focused()).toBe("Import themes…");
  await press("Shift+Tab");
  expect(await focused()).toBe("Primer, GitHub default");
  await press("ArrowDown");
  expect(await focused()).toBe("Dracula Theme, Dark");
  await untilRedrawn(popup, () => press("Space"));
  await expectInUse(theme(popup, "Dracula Theme"));
  await press("ArrowUp");
  expect(await focused()).toBe("Primer, GitHub default");
  await press("Space");
  await expectInUse(githubColors(popup));
  await expect.poll(focused).toBe("Primer, GitHub default");
});

test("holding Enter on a remove button removes one item, and every click removes one", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  const remove = popup.locator("#themes").getByRole("button", { name: /^Remove/ });
  await remove.first().focus();
  for (let press = 0; press < 5; press++) {
    await popup.keyboard.down("Enter");
    await popup.waitForTimeout(50);
  }
  await popup.keyboard.up("Enter");
  await expect(themes(popup)).toHaveCount(3);
  await expect(remove.first()).toBeFocused();
  await popup.keyboard.press("Enter");
  await expect(themes(popup)).toHaveCount(2);
  // The next one comes up below the pointer, so clicking on goes through the list, however fast.
  const { x, y } = (await remove.first().boundingBox())!;
  for (const clickCount of [1, 2]) {
    await popup.mouse.click(x + 14, y + 14, { clickCount });
    await expect(themes(popup)).toHaveCount(2 - clickCount);
  }
});

test("every control has a name", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  const controls = await popup.locator("input:visible, button:visible").all();
  expect(controls).toHaveLength(14);
  for (const control of controls) await expect(control).toHaveAccessibleName(/\w/);
  await expect(popup.getByRole("group", { name: "Themes" })).toBeVisible();
  await expect(popup.getByRole("button", { name: "Remove Catppuccin Latte" })).toBeVisible();
});

test("keeps themes and the choice in use after the browser restarts", async ({}, testInfo) => {
  const profile = testInfo.outputPath("profile");
  const before = await openProfile(profile);
  await file(before.popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(before.popup, "Latte").click();
  // The click shows right away, but the browser must not close before it is saved.
  const saved = (popup: Page) => popup.evaluate(async () => (await chrome.storage.local.get<{ state: { activeId: string | null } }>("state")).state.activeId);
  await expect.poll(() => saved(before.popup)).toContain("latte");
  await before.context.close();

  const after = await openProfile(profile);
  await expect(themes(after.popup)).toHaveCount(4);
  await expectInUse(theme(after.popup, "Latte"));
  await githubColors(after.popup).click();
  await expect.poll(() => saved(after.popup)).toBeNull();
  await after.context.close();

  const last = await openProfile(profile);
  await expect(themes(last.popup)).toHaveCount(4);
  await expectInUse(githubColors(last.popup));
  await last.context.close();
});
