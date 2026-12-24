import type { Page } from "@playwright/test";
import { expect, launch, openPopup, test } from "./extension";
import { background, CASCADIA, fakeGitHub, fixtureFile, GITHUB_DARK, HACK, LATTE_PAGE, provideFont, theme } from "./github";

const ARIAL = "Test Sans";
const EVIL = `Evil"; } body { display: none } <b>`;

const tab = (popup: Page, name: string) => popup.getByRole("tab", { name });
const fonts = (popup: Page) => popup.locator("#fonts button[aria-pressed]");
const font = (popup: Page, name: string) => fonts(popup).filter({ hasText: name });
const inline = (popup: Page) => popup.getByRole("checkbox", { name: "Use for inline code" });
const ligatures = (popup: Page) => popup.getByRole("checkbox", { name: "Ligatures" });
const status = (popup: Page) => popup.getByRole("status");
const addButton = (popup: Page) => popup.getByRole("button", { name: "Add font…" });
const search = (popup: Page) => popup.getByRole("searchbox", { name: "Search installed fonts" });
const showAll = (popup: Page) => popup.getByRole("checkbox", { name: "Show all fonts" });
const installed = (popup: Page) => popup.locator("#installed button:visible");
const family = (popup: Page, selector: string) =>
  popup.locator(selector).evaluateAll((elements) => elements.map((element) => getComputedStyle(element).fontFamily.split(",")[0]!.replaceAll('"', "")));
const saveFails = (popup: Page) =>
  popup.evaluate(() => { chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded")); });

/** Opens the font tab on a computer where Hack, Cascadia Code and a font for text are installed. */
async function openFontTab(popup: Page): Promise<void> {
  await popup.bringToFront();
  await provideFont(popup, HACK);
  await provideFont(popup, CASCADIA);
  await popup.evaluate(({ names, sans }) => {
    // Drawn with an unequal width, by a font that is on every computer.
    document.fonts.add(new FontFace(sans, "local(Arial), local('Liberation Sans'), local('DejaVu Sans')"));
    chrome.fontSettings.getFontList = async () => names.map((fontId) => ({ fontId, displayName: fontId }));
  }, { names: [HACK, "Not Really There", ARIAL, CASCADIA, "Marlett", EVIL, CASCADIA], sans: ARIAL });
  await popup.evaluate((name) => document.fonts.load(`14px "${name}"`), ARIAL);
  await tab(popup, "Font").click();
}

async function add(popup: Page, name: string): Promise<void> {
  await addButton(popup).click();
  await installed(popup).filter({ hasText: name }).click();
  await expect(font(popup, name)).toHaveAttribute("aria-pressed", "true");
}

async function openCode(popup: Page, mode?: string) {
  await fakeGitHub(popup.context(), mode);
  const page = await popup.context().newPage();
  await page.goto("https://github.com/owner/repo");
  await page.evaluate(() => {
    document.body.innerHTML = `<pre class="react-code-text">a</pre><p class="markdown-body"><code>b</code></p>`;
  });
  const first = (selector: string) => page.locator(selector).evaluate((element) => getComputedStyle(element).fontFamily.split(",")[0]!.replaceAll('"', ""));
  return { page, code: () => first(".react-code-text"), inlineCode: () => first(".markdown-body code") };
}

test("starts empty, and explains how to add a font", async ({ popup }) => {
  await openFontTab(popup);
  await expect(popup.getByText(/Add a font to use it for code/)).toBeVisible();
  await expect(fonts(popup)).toHaveCount(0);
  await expect(inline(popup)).toBeDisabled();
  await expect(ligatures(popup)).toBeDisabled();
});

test("adds, switches, turns off and removes fonts on an open GitHub page", async ({ popup }) => {
  const { code, inlineCode } = await openCode(popup);
  const before = await code();
  await openFontTab(popup);

  await add(popup, HACK);
  await expect(status(popup)).toHaveText(`Code uses ${HACK}.`);
  await expect.poll(code).toBe(HACK);
  await expect(popup.getByText(/Add a font to use it for code/)).toBeHidden();
  await expect(inline(popup)).not.toBeChecked();
  await inline(popup).check();
  await expect.poll(inlineCode).toBe(HACK);

  await add(popup, CASCADIA);
  await expect.poll(code).toBe(CASCADIA);
  await expect(fonts(popup)).toHaveCount(2);
  await expect(font(popup, HACK)).toHaveAttribute("aria-pressed", "false");
  expect(await family(popup, "#fonts .name")).toEqual([HACK, CASCADIA]);

  await font(popup, HACK).click();
  await expect.poll(code).toBe(HACK);

  await font(popup, HACK).click();
  await expect(status(popup)).toHaveText("Code uses GitHub’s own font.");
  await expect.poll(code).toBe(before);
  await expect(fonts(popup)).toHaveCount(2);
  await expect(inline(popup)).toBeDisabled();
  await expect(inline(popup)).toBeChecked();

  await font(popup, CASCADIA).click();
  await expect.poll(inlineCode).toBe(CASCADIA);
  await popup.getByRole("button", { name: `Remove ${HACK}` }).click();
  await expect(status(popup)).toHaveText(`Removed ${HACK}.`);
  expect(await code()).toBe(CASCADIA);
  await popup.getByRole("button", { name: `Remove ${CASCADIA}` }).click();
  await expect.poll(code).toBe(before);
  await expect(fonts(popup)).toHaveCount(0);
  await expect(addButton(popup)).toBeFocused();
});

test("offers installed fixed-width fonts by name, each in its own font", async ({ popup }) => {
  await openFontTab(popup);
  await addButton(popup).click();
  await expect(popup.getByText("Only fonts installed on this computer can be used.")).toBeVisible();
  await expect(tab(popup, "Font")).toBeHidden();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK]);
  expect(await family(popup, "#installed button:not([hidden] *) .name")).toEqual([CASCADIA, HACK]);

  // Missing fonts, symbols and names that could change the CSS are never offered.
  await showAll(popup).check();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK, ARIAL]);
  await installed(popup).filter({ hasText: ARIAL }).click();
  await expect(font(popup, ARIAL)).toHaveAttribute("aria-pressed", "true");
});

test("searches installed fonts, and says what to do when one is missing", async ({ popup }) => {
  await openFontTab(popup);
  await addButton(popup).click();
  await search(popup).fill("nerd");
  await expect(installed(popup)).toHaveText([HACK]);
  await expect(status(popup)).toBeEmpty();

  await search(popup).fill("sans");
  await expect(installed(popup)).toHaveCount(0);
  await expect(status(popup)).toContainText("No fixed-width font has this name");
  await showAll(popup).check();
  await expect(installed(popup)).toHaveText([ARIAL]);

  for (const text of ["Fira Code", EVIL, "</style><b>"]) {
    await search(popup).fill(text);
    await expect(installed(popup)).toHaveCount(0);
    await expect(status(popup)).toContainText("Install the font on this computer first");
  }
  await expect(search(popup)).toBeVisible();

  // Opening it again starts over.
  await popup.getByRole("button", { name: "Back" }).click();
  await expect(status(popup)).toBeEmpty();
  await addButton(popup).click();
  await expect(search(popup)).toHaveValue("");
  await expect(installed(popup)).toHaveText([CASCADIA, HACK]);
});

test("a font that is already in the list is used, and not listed twice", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, HACK);
  await add(popup, CASCADIA);
  await add(popup, HACK);
  await expect(fonts(popup)).toHaveText([HACK, CASCADIA]);
});

test("marks a font that is no longer installed", async ({ popup }) => {
  // A made-up name, because Hack can really be installed on the computer that runs this.
  const name = "Test Mono";
  await openFontTab(popup);
  await provideFont(popup, HACK, [name]);
  await popup.evaluate((fontId) => { chrome.fontSettings.getFontList = async () => [{ fontId, displayName: fontId }]; }, name);
  await add(popup, name);
  await expect(popup.getByText("Not installed")).toHaveCount(0);
  await popup.reload();
  await tab(popup, "Font").click();
  await expect(font(popup, name)).toContainText("Not installed");
});

test("says when a font cannot be saved, and shows the one still in use", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, HACK);
  await saveFails(popup);
  await addButton(popup).click();
  await installed(popup).filter({ hasText: CASCADIA }).click();
  await expect(status(popup)).toContainText("could not be saved");
  await expect(fonts(popup)).toHaveText([HACK]);
  await font(popup, HACK).click();
  await expect(status(popup)).toContainText("could not be saved");
  await expect(font(popup, HACK)).toHaveAttribute("aria-pressed", "true");
});

test("says when the installed fonts cannot be listed", async ({ popup }) => {
  await openFontTab(popup);
  await popup.evaluate(() => { chrome.fontSettings.getFontList = () => Promise.reject(new Error("No fonts")); });
  await addButton(popup).click();
  await expect(status(popup)).toContainText("could not be listed");
});

test("lists the fonts of this computer", async ({ popup }) => {
  await tab(popup, "Font").click();
  await addButton(popup).click();
  await showAll(popup).check();
  await expect(installed(popup).first()).toBeVisible();
});

test("the page for adding a font can be used right away with 500 fonts", async ({ popup }) => {
  const names = Array.from({ length: 500 }, (_, index) => `Font ${String(index).padStart(3, "0")}`);
  await openFontTab(popup);
  await provideFont(popup, CASCADIA, names);
  const times = await popup.evaluate(async (names) => {
    chrome.fontSettings.getFontList = async () => names.map((fontId) => ({ fontId, displayName: fontId }));
    const start = performance.now();
    const frames = [start];
    let first = 0;
    document.getElementById("add-font")!.click();
    while (document.querySelectorAll("#installed li").length < names.length) {
      await new Promise(requestAnimationFrame);
      frames.push(performance.now());
      if (!first && document.querySelector("#installed li")) first = performance.now() - start;
    }
    return { first, longest: Math.max(...frames.slice(1).map((time, index) => time - frames[index]!)) };
  }, names);
  expect(times.first).toBeLessThan(500);
  expect(times.longest).toBeLessThan(500);
  await search(popup).fill("Font 49");
  await expect(installed(popup)).toHaveCount(10);
});

test("a font typed in an earlier version is in the list and still in use", async ({ popup }) => {
  await popup.evaluate(() => chrome.storage.local.set({
    // Every browser has a font by one of these names.
    state: { themes: [], activeId: null, font: { family: "'No Such Font 123', Arial, 'Liberation Sans', 'DejaVu Sans'", inline: true, ligatures: false } },
  }));
  await popup.reload();
  await tab(popup, "Font").click();
  await expect(fonts(popup)).toHaveCount(1);
  await expect(fonts(popup)).toHaveAttribute("aria-pressed", "true");
  await expect(fonts(popup)).toHaveText(/^(Arial|Liberation Sans|DejaVu Sans)$/);
  await expect(inline(popup)).toBeChecked();
});

test("themes and fonts are independent", async ({ popup }) => {
  const { page, code } = await openCode(popup, "dark");
  await popup.bringToFront();
  await popup.getByLabel("Import theme…").setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await openFontTab(popup);
  await add(popup, HACK);
  await expect.poll(code).toBe(HACK);
  expect(await background(page)).toBe(LATTE_PAGE);

  await tab(popup, "Themes").click();
  await theme(popup, "Latte").click();
  await expect.poll(() => background(page)).toBe(GITHUB_DARK);
  expect(await code()).toBe(HACK);
});

test("keeps the fonts and their settings after the browser restarts", async ({}, testInfo) => {
  const profile = testInfo.outputPath("profile");
  const open = async () => {
    const context = await launch(profile);
    const popup = await context.newPage();
    await openPopup(popup);
    return { context, popup };
  };
  const before = await open();
  await openFontTab(before.popup);
  await add(before.popup, HACK);
  await add(before.popup, CASCADIA);
  await ligatures(before.popup).check();
  await expect
    .poll(() => before.popup.evaluate(async () => (await chrome.storage.local.get<{ state: { font: { ligatures: boolean } } }>("state")).state.font.ligatures))
    .toBe(true);
  await before.context.close();

  const after = await open();
  await openFontTab(after.popup);
  await expect(fonts(after.popup)).toHaveCount(2);
  await expect(font(after.popup, CASCADIA)).toHaveAttribute("aria-pressed", "true");
  await expect(ligatures(after.popup)).toBeChecked();
  await expect(inline(after.popup)).not.toBeChecked();
  await after.context.close();
});

test("works with only the keyboard, and keeps the focus where the user is", async ({ popup }) => {
  const press = (key: string) => popup.keyboard.press(key);
  await openFontTab(popup);
  await tab(popup, "Themes").click();
  await press("ArrowRight");
  await expect(tab(popup, "Font")).toBeFocused();
  await press("Tab");
  await expect(addButton(popup)).toBeFocused();

  await press("Enter");
  await expect(search(popup)).toBeFocused();
  await press("Shift+Tab");
  await press("Space");
  await expect(addButton(popup)).toBeFocused();
  await expect(tab(popup, "Font")).toHaveAttribute("aria-selected", "true");

  await press("Enter");
  await expect(installed(popup)).toHaveCount(2);
  await popup.keyboard.type("hack");
  await press("Tab");
  await expect(showAll(popup)).toBeFocused();
  await press("Tab");
  await expect(installed(popup).filter({ hasText: HACK })).toBeFocused();
  await press("Enter");
  await expect(font(popup, HACK)).toBeFocused();
  await expect(font(popup, HACK)).toHaveAttribute("aria-pressed", "true");

  await press("Space");
  await expect(font(popup, HACK)).toHaveAttribute("aria-pressed", "false");
  await expect(font(popup, HACK)).toBeFocused();
  await press("Space");
  await expect(inline(popup)).toBeEnabled();
  await press("Tab");
  await expect(popup.getByRole("button", { name: `Remove ${HACK}` })).toBeFocused();
  await press("Tab");
  await press("Space");
  await expect(inline(popup)).toBeChecked();
  await press("Tab");
  await press("Space");
  await expect(ligatures(popup)).toBeChecked();
});

test("every control has a name", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, HACK);
  const named = async (count: number) => {
    const controls = await popup.locator("input:visible, button:visible").all();
    expect(controls).toHaveLength(count);
    for (const control of controls) await expect(control).toHaveAccessibleName(/\w/);
  };
  await named(7);
  await expect(popup.getByRole("group", { name: "Code fonts" })).toBeVisible();
  await addButton(popup).click();
  await expect(installed(popup)).toHaveCount(2);
  await named(5);
  await expect(popup.getByRole("region", { name: "Add a font" })).toBeVisible();
  await expect(search(popup)).toHaveAccessibleDescription("Only fonts installed on this computer can be used.");
});

test("tabs start on the themes, and arrow keys move between them", async ({ popup }) => {
  await expect(popup.getByRole("tabpanel", { name: "Themes" })).toBeVisible();
  await expect(popup.getByRole("tabpanel", { name: "Font" })).toBeHidden();
  await tab(popup, "Themes").focus();
  for (const [key, name] of [["ArrowRight", "Font"], ["ArrowLeft", "Themes"], ["End", "Font"], ["Home", "Themes"], ["ArrowLeft", "Font"]] as const) {
    await popup.keyboard.press(key);
    await expect(tab(popup, name)).toBeFocused();
    await expect(popup.getByRole("tabpanel", { name })).toBeVisible();
  }
});
