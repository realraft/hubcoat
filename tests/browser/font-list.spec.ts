import type { Page } from "@playwright/test";
import { expect, openProfile, test } from "./extension";
import {
  background, CASCADIA, expectInUse, fakeGitHub, firstFonts, fixtureFile, GITHUB_DARK, githubColors, HACK, LATTE_PAGE, listFonts,
  provideFont, status, tab, theme, untilRedrawn,
} from "./github";

const SANS = "Test Sans";
const EVIL = `Evil"; } body { display: none } <b>`;

const githubFont = (popup: Page) => popup.locator("#github-font");
const fonts = (popup: Page) => popup.locator("#fonts .use:not(#github-font)");
const font = (popup: Page, name: string) => fonts(popup).filter({ hasText: name });
const inline = (popup: Page) => popup.getByRole("checkbox", { name: "Use for inline code" });
const ligatures = (popup: Page) => popup.getByRole("checkbox", { name: "Ligatures (e.g. != becomes ≠)" });
const noLigatures = (popup: Page) => popup.getByText("Not in this font");
const installedNote = (popup: Page) => popup.getByRole("region", { name: "Add a code font" }).getByRole("status");
const addButton = (popup: Page) => popup.getByRole("button", { name: "Add font…" });
const search = (popup: Page) => popup.getByRole("searchbox", { name: "Search installed fonts" });
const onlyFixedWidth = (popup: Page) => popup.getByRole("checkbox", { name: "Only show fixed-width fonts Recommended" });
const installed = (popup: Page) => popup.locator("#installed button:visible");
const saveFails = (popup: Page) =>
  popup.evaluate(() => { chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded")); });

/** Opens the font tab on a computer where Hack, Cascadia Code and a font for text are installed. */
async function openFontTab(popup: Page): Promise<void> {
  await popup.bringToFront();
  await provideFont(popup, HACK);
  await provideFont(popup, CASCADIA);
  await listFonts(popup, [HACK, "Not Really There", SANS, CASCADIA, "Marlett", EVIL, CASCADIA]);
  await popup.evaluate((sans) => {
    // Drawn with an unequal width, by a font that is on every computer.
    document.fonts.add(new FontFace(sans, "local(Arial), local('Liberation Sans'), local('DejaVu Sans')"));
  }, SANS);
  await popup.evaluate((name) => document.fonts.load(`14px "${name}"`), SANS);
  await tab(popup, "Code fonts").click();
}

async function add(popup: Page, name: string): Promise<void> {
  await addButton(popup).click();
  await installed(popup).filter({ hasText: name }).click();
  await expectInUse(font(popup, name));
}

async function openCode(popup: Page, mode?: string) {
  await fakeGitHub(popup.context(), mode);
  const page = await popup.context().newPage();
  await page.goto("https://github.com/owner/repo");
  await page.evaluate(() => {
    document.body.innerHTML = `<pre class="react-code-text">a</pre><p class="markdown-body"><code>b</code></p>`;
  });
  const first = async (selector: string) => (await firstFonts(page.locator(selector)))[0]!;
  return { page, code: () => first(".react-code-text"), inlineCode: () => first(".markdown-body code") };
}

test("an import that ends while a font is being added switches to the new icons", async ({ popup }) => {
  await tab(popup, "Themes").click();
  // Holds the import back until the page for adding a font is open.
  await popup.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      await new Promise<void>((go) => Object.assign(window, { go }));
      return read.call(this);
    };
  });
  await popup.locator("#file").setInputFiles(fixtureFile("material-icons"));
  await tab(popup, "Code fonts").click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  await expect(popup.getByRole("heading", { name: "Add a code font" })).toBeVisible();
  await popup.evaluate(() => (window as unknown as { go(): void }).go());
  await expect(popup.locator("#icon-packs li")).toHaveCount(2);
  await expect(tab(popup, "File icons")).toHaveAttribute("aria-selected", "true");
  await expect(popup.getByRole("heading", { name: "Add a code font" })).toBeHidden();
  await expect(popup.locator(".main-button:visible")).toHaveText(["Import icons…"]);
});

test("starts empty, and explains how to add a font", async ({ popup }) => {
  await openFontTab(popup);
  await expect(popup.getByText(/Add a font for code on GitHub/)).toBeVisible();
  await expect(fonts(popup)).toHaveCount(0);
  await expectInUse(githubFont(popup));
  await expect(githubFont(popup)).toHaveText(/\S.*GitHub default$/);
  await expect(inline(popup)).toBeDisabled();
  await expect(ligatures(popup)).toBeDisabled();
  // None of the fonts that GitHub uses for code has any, but nothing is known if none of them is installed.
  const known = !(await githubFont(popup).textContent())!.startsWith("Fixed-width font");
  await expect(noLigatures(popup)).toBeVisible({ visible: known });
});

test("adds, switches and removes fonts on an open GitHub page, and returns to GitHub's", async ({ popup }) => {
  const { code, inlineCode } = await openCode(popup);
  const before = await code();
  await openFontTab(popup);

  await add(popup, HACK);
  await expect(status(popup)).toBeEmpty();
  await expect.poll(code).toBe(HACK);
  await expect(popup.getByText(/Add a font for code on GitHub/)).toBeHidden();
  await expect(inline(popup)).not.toBeChecked();
  // The word in the setting's name shows what it does.
  const example = async () => (await firstFonts(popup.locator("#inline-code")))[0]!;
  expect(await example()).toBe("ui-monospace");
  await inline(popup).check();
  await expect.poll(inlineCode).toBe(HACK);
  expect(await example()).toBe(HACK);

  await add(popup, CASCADIA);
  await expect.poll(code).toBe(CASCADIA);
  await expect(fonts(popup)).toHaveCount(2);
  await expect(font(popup, HACK)).toHaveAttribute("aria-current", "false");
  expect(await firstFonts(fonts(popup).locator(".name"))).toEqual([CASCADIA, HACK]);

  await font(popup, HACK).click();
  await expect.poll(code).toBe(HACK);
  await font(popup, HACK).click();
  await expectInUse(font(popup, HACK));
  expect(await code()).toBe(HACK);

  await githubFont(popup).click();
  await expect.poll(code).toBe(before);
  await expectInUse(githubFont(popup));
  await expect(fonts(popup)).toHaveCount(2);
  await expect(inline(popup)).toBeDisabled();
  await expect(inline(popup)).toBeChecked();
  expect(await example()).toBe("ui-monospace");

  await font(popup, CASCADIA).click();
  await expect.poll(inlineCode).toBe(CASCADIA);
  await popup.getByRole("button", { name: `Remove ${HACK}` }).click();
  await expect(fonts(popup)).toHaveCount(1);
  await expect(status(popup)).toBeEmpty();
  expect(await code()).toBe(CASCADIA);
  await popup.getByRole("button", { name: `Remove ${CASCADIA}` }).click();
  await expect.poll(code).toBe(before);
  await expect(fonts(popup)).toHaveCount(0);
  await expect(githubFont(popup)).toBeFocused();
  await expectInUse(githubFont(popup));
});

test("offers installed fixed-width fonts by name, each in its own font", async ({ popup }) => {
  await openFontTab(popup);
  const header = () => popup.locator("header:visible").boundingBox();
  const before = await header();
  await addButton(popup).click();
  await expect(popup.getByText("Only fonts installed on this computer can be used.")).toBeVisible();
  await expect(tab(popup, "Code fonts")).toBeHidden();
  expect(await header()).toEqual(before);
  await expect(onlyFixedWidth(popup)).toBeChecked();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK]);
  expect(await firstFonts(popup.locator("#installed button:not([hidden] *) .name"))).toEqual([CASCADIA, HACK]);

  // Missing fonts, symbols and names that could change the CSS are never offered.
  await onlyFixedWidth(popup).uncheck();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK, SANS]);
  await onlyFixedWidth(popup).check();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK]);
  await onlyFixedWidth(popup).uncheck();
  await installed(popup).filter({ hasText: SANS }).click();
  await expectInUse(font(popup, SANS));
});

test("does not offer a font again that is in the list already, until it is removed", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, HACK);
  await addButton(popup).click();
  await expect(installed(popup)).toHaveText([CASCADIA]);
  await search(popup).fill("hack");
  await expect(installed(popup)).toHaveCount(0);
  await expect(installedNote(popup)).toHaveText("Already in your list.");
  await search(popup).fill("cascadia");
  await expect(installedNote(popup)).toBeEmpty();
  await installed(popup).click();

  // Only the font without a fixed width is left.
  await addButton(popup).click();
  await expect(installedNote(popup)).toHaveText("Already in your list. Turn off the option above to see others.");
  await onlyFixedWidth(popup).uncheck();
  await expect(installed(popup)).toHaveText([SANS]);
  await popup.getByRole("button", { name: "Back" }).click();
  await popup.getByRole("button", { name: `Remove ${HACK}` }).click();
  await addButton(popup).click();
  await expect(installed(popup)).toHaveText([HACK]);
});

test("offers a removed font again, also when the removal is saved only after opening the page", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, HACK);
  await popup.evaluate(() => {
    const save = chrome.storage.local.set.bind(chrome.storage.local);
    chrome.storage.local.set = async (items: object) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return save(items);
    };
  });
  await popup.getByRole("button", { name: `Remove ${HACK}` }).click();
  await addButton(popup).click();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK]);
});

test("searches installed fonts, and says what to do when one is missing", async ({ popup }) => {
  await openFontTab(popup);
  await addButton(popup).click();
  await search(popup).fill("nerd");
  await expect(installed(popup)).toHaveText([HACK]);
  await expect(installedNote(popup)).toBeEmpty();

  await search(popup).fill("sans");
  await expect(installed(popup)).toHaveCount(0);
  await expect(installedNote(popup)).toContainText("No fixed-width font has this name");
  await onlyFixedWidth(popup).uncheck();
  await expect(installed(popup)).toHaveText([SANS]);

  for (const text of ["Fira Code", EVIL, "</style><b>"]) {
    await search(popup).fill(text);
    await expect(installed(popup)).toHaveCount(0);
    await expect(installedNote(popup)).toContainText("Install the font on this computer first");
  }
  await expect(search(popup)).toBeVisible();

  // Opening it again starts over.
  await popup.getByRole("button", { name: "Back" }).click();
  await addButton(popup).click();
  await expect(search(popup)).toHaveValue("");
  await expect(installedNote(popup)).toBeEmpty();
  await expect(installed(popup)).toHaveText([CASCADIA, HACK]);
});

test("holding Enter on the back button does not open the page again", async ({ popup }) => {
  await openFontTab(popup);
  await addButton(popup).click();
  await popup.getByRole("button", { name: "Back" }).focus();
  for (let press = 0; press < 5; press++) {
    await popup.keyboard.down("Enter");
    await popup.waitForTimeout(50);
  }
  await popup.keyboard.up("Enter");
  await expect(addButton(popup)).toBeFocused();
  await popup.keyboard.press("Enter");
  await expect(search(popup)).toBeFocused();
});

test("the installed fonts can be clicked up to their right edge, and the first one that a search leaves has no line above it", async ({ popup }) => {
  await openFontTab(popup);
  await addButton(popup).click();
  await expect(installed(popup)).toHaveCount(2);
  const row = popup.locator("#installed li:visible").first();
  const { x, y, width, height } = (await row.boundingBox())!;
  expect(await popup.evaluate(([x, y]) => document.elementFromPoint(x!, y!)!.closest("button") !== null, [x + width - 4, y + height / 2])).toBe(true);
  await search(popup).fill(HACK);
  await expect(installed(popup)).toHaveText([HACK]);
  await expect(row).toHaveCSS("border-top-width", "0px");
});

test("a double click opens or closes the page for adding a font, and does nothing else", async ({ popup }) => {
  // A list as long as the page for adding a font.
  const list = Array.from({ length: 6 }, (_, index) => `Old ${index}`);
  await popup.evaluate((fonts) => chrome.storage.local.set({ state: { fonts } }), list);
  await popup.reload();
  await openFontTab(popup);
  await expect(fonts(popup)).toHaveCount(list.length);
  const click = ([x, y]: number[], clickCount: number) => popup.mouse.click(x!, y!, { clickCount });
  const at = ([x, y]: number[]) => popup.evaluate(([x, y]) => document.elementFromPoint(x!, y!)!.closest("button")?.textContent ?? "", [x, y]);
  const boxes = (selector: string) => popup.locator(selector).evaluateAll((all) => all.map((item) => item.getBoundingClientRect().toJSON() as DOMRect));

  // Where a remove button in the list and an installed font on the page are in the same place.
  await addButton(popup).click();
  await expect(installed(popup)).toHaveCount(2);
  const rows = await boxes("#installed li:not([hidden])");
  await popup.getByRole("button", { name: "Back" }).click();
  const spots = (await boxes("#fonts li .remove")).map(({ x, y, width, height }) => [x + width / 2, y + height / 2]);
  const spot = spots.find(([, y]) => rows.some(({ top, bottom }) => y! > top && y! < bottom))!;
  expect(spot, "a place where both are").toBeDefined();

  await addButton(popup).click();
  // Rows are only drawn when they come into view.
  await expect.poll(() => at(spot)).toBe(CASCADIA);
  await click(spot, 1);
  await expect(addButton(popup)).toBeVisible();
  await click(spot, 2);
  await popup.waitForTimeout(200);
  // The first click added a font, and the second one did not remove any.
  await expect(fonts(popup)).toHaveCount(list.length + 1);
  // A click of its own does remove it.
  await popup.waitForTimeout(400);
  await click(spot, 1);
  await expect(fonts(popup)).toHaveCount(list.length);

  // The button to add a font, moved to where the first installed one comes up.
  const { x, y, height } = rows[0]!;
  await popup.addStyleTag({ content: `#add-font { position: fixed; left: ${x}px; top: ${y}px; height: ${height}px; width: 200px }` });
  const first = [x + 50, y + height / 2];
  const before = await fonts(popup).allTextContents();
  await click(first, 1);
  await expect.poll(() => at(first)).toBe(HACK);
  await click(first, 2);
  await popup.waitForTimeout(200);
  await expect(installed(popup)).toHaveText([HACK]);
  await popup.getByRole("button", { name: "Back" }).click();
  await expect(fonts(popup)).toHaveText(before);
});

test("ligatures can only be chosen for a font that has them, and stay as they were", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, CASCADIA);
  await expect(ligatures(popup)).toBeEnabled();
  // Its name shows the font's own ligature, also before it is turned on.
  const examples = popup.locator("#no-ligature, #ligature");
  const drawn = () => examples.evaluateAll((all) => all.map((example) => [example.textContent, getComputedStyle(example).fontVariantLigatures]));
  expect(await drawn()).toEqual([["!=", "none"], ["!=", "normal"]]);
  expect(await firstFonts(examples)).toEqual([CASCADIA, CASCADIA]);
  await ligatures(popup).check();
  await add(popup, HACK);
  expect(await drawn()).toEqual([["!=", "none"], ["≠", "normal"]]);
  await expect(noLigatures(popup)).toBeVisible();
  await expect(ligatures(popup)).toBeDisabled();
  await expect(ligatures(popup)).toBeChecked();
  await expect(ligatures(popup)).toHaveAccessibleDescription("Not in this font");
  await expect(inline(popup)).toBeEnabled();
  await font(popup, CASCADIA).click();
  await expect(noLigatures(popup)).toBeHidden();
  await expect(ligatures(popup)).toBeEnabled();
  await expect(ligatures(popup)).toBeChecked();
});

test("the sample shows the font, its ligatures and the theme's colors and italics", async ({ popup }) => {
  await popup.bringToFront();
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await openFontTab(popup);
  const sample = popup.locator("#sample");
  const style = (selector: string, property: string) =>
    popup.locator(selector).evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
  const original = await style("#sample", "font-family");
  expect(await style("#sample .pl-en", "color")).toBe("rgb(30, 102, 245)");
  expect(await style("#sample .pl-en", "font-style")).toBe("italic");
  expect(await style("#sample .pl-k", "font-style")).toBe("normal");

  await add(popup, CASCADIA);
  expect(await firstFonts(sample)).toEqual([CASCADIA]);
  expect(await style("#sample", "font-variant-ligatures")).toBe("none");
  const separate = await sample.screenshot();
  await ligatures(popup).check();
  await expect(sample).toHaveCSS("font-variant-ligatures", "normal");
  expect((await sample.screenshot()).equals(separate)).toBe(false);

  await githubFont(popup).click();
  await expect(sample).toHaveCSS("font-family", original);
  await tab(popup, "Themes").click();
  await githubColors(popup).click();
  await tab(popup, "Code fonts").click();
  await expect(popup.locator("#sample .pl-en")).toHaveCSS("font-style", "normal");
  await expect(popup.locator("#sample .pl-en")).toHaveCSS("color", "rgb(102, 57, 186)");
});

test("marks a font that is no longer installed", async ({ popup }) => {
  // A made-up name, because Hack can really be installed on the computer that runs this.
  const name = "Test Mono";
  await openFontTab(popup);
  await provideFont(popup, HACK, [name]);
  await listFonts(popup, [name]);
  await add(popup, name);
  await expect(popup.getByText("Not installed")).toHaveCount(0);
  await popup.reload();
  await tab(popup, "Code fonts").click();
  await expect(font(popup, name)).toContainText("Not installed");
  await expect(ligatures(popup)).toBeEnabled();
});

test("says when a font cannot be saved, and shows the one still in use", async ({ popup }) => {
  await openFontTab(popup);
  await add(popup, HACK);
  await saveFails(popup);
  await addButton(popup).click();
  await installed(popup).filter({ hasText: CASCADIA }).click();
  await expect(status(popup)).toContainText("could not be saved");
  await expect(fonts(popup)).toHaveText([HACK]);
  await githubFont(popup).click();
  await expect(status(popup)).toContainText("could not be saved");
  await expectInUse(font(popup, HACK));
});

test("says when the installed fonts cannot be listed", async ({ popup }) => {
  await openFontTab(popup);
  await popup.evaluate(() => { chrome.fontSettings.getFontList = () => Promise.reject(new Error("No fonts")); });
  await addButton(popup).click();
  await expect(installedNote(popup)).toContainText("could not be listed");
  await search(popup).fill("hack");
  await expect(installedNote(popup)).toHaveText("The fonts on this computer could not be listed.");
  // Opening the page again tries again.
  await listFonts(popup, []);
  await popup.getByRole("button", { name: "Back" }).click();
  await addButton(popup).click();
  await expect(installedNote(popup)).toContainText("No installed font has this name.");
});

test("lists the fonts of this computer", async ({ popup }) => {
  await tab(popup, "Code fonts").click();
  await addButton(popup).click();
  await onlyFixedWidth(popup).uncheck();
  await expect(installed(popup).first()).toBeVisible();
});

test("the page for adding a font can be used right away with 500 fonts, which squeeze nothing", async ({ popup }) => {
  const names = Array.from({ length: 500 }, (_, index) => `Font ${String(index).padStart(3, "0")}`);
  await openFontTab(popup);
  await provideFont(popup, CASCADIA, names);
  const header = () => popup.locator("header:visible").boundingBox();
  const listTop = async () => (await popup.locator("#installed").boundingBox())!.y;
  const before = await header();
  await listFonts(popup, names);
  const times = await popup.evaluate(async (names) => {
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
  expect(await header()).toEqual(before);
  const top = await listTop();
  await search(popup).fill("Font 499");
  await expect(installed(popup)).toHaveCount(1);
  expect(await listTop()).toBe(top);
});

test("themes and fonts are independent", async ({ popup }) => {
  const { page, code } = await openCode(popup, "dark");
  await popup.bringToFront();
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await openFontTab(popup);
  await add(popup, HACK);
  await expect.poll(code).toBe(HACK);
  expect(await background(page)).toBe(LATTE_PAGE);

  await tab(popup, "Themes").click();
  await githubColors(popup).click();
  await expect.poll(() => background(page)).toBe(GITHUB_DARK);
  expect(await code()).toBe(HACK);
});

test("keeps the fonts and their settings after the browser restarts", async ({}, testInfo) => {
  const profile = testInfo.outputPath("profile");
  const before = await openProfile(profile);
  await openFontTab(before.popup);
  await add(before.popup, HACK);
  await add(before.popup, CASCADIA);
  await ligatures(before.popup).check();
  await expect
    .poll(() => before.popup.evaluate(async () => (await chrome.storage.local.get<{ state: { font: { ligatures: boolean } } }>("state")).state.font.ligatures))
    .toBe(true);
  await before.context.close();

  const after = await openProfile(profile);
  await openFontTab(after.popup);
  await expect(fonts(after.popup)).toHaveCount(2);
  await expectInUse(font(after.popup, CASCADIA));
  await expect(ligatures(after.popup)).toBeChecked();
  await expect(inline(after.popup)).not.toBeChecked();
  await after.context.close();
});

test("works with only the keyboard, and keeps the focus where the user is", async ({ popup }) => {
  const press = (key: string) => popup.keyboard.press(key);
  await openFontTab(popup);
  await tab(popup, "Themes").click();
  await press("ArrowLeft");
  await expect(tab(popup, "Code fonts")).toBeFocused();
  await press("Tab");
  await expect(githubFont(popup)).toBeFocused();
  await press("Tab");
  await expect(addButton(popup)).toBeFocused();

  await press("Enter");
  await expect(search(popup)).toBeFocused();
  await press("Shift+Tab");
  await press("Space");
  await expect(addButton(popup)).toBeFocused();
  await expect(tab(popup, "Code fonts")).toHaveAttribute("aria-selected", "true");

  await press("Enter");
  await expect(installed(popup)).toHaveCount(2);
  await popup.keyboard.type("cascadia");
  await press("Tab");
  await expect(onlyFixedWidth(popup)).toBeFocused();
  await press("Tab");
  await expect(installed(popup).filter({ hasText: CASCADIA })).toBeFocused();
  await press("Enter");
  await expect(font(popup, CASCADIA)).toBeFocused();
  await expectInUse(font(popup, CASCADIA));

  await press("ArrowUp");
  await untilRedrawn(popup, () => press("Space"));
  await expectInUse(githubFont(popup));
  await expect(githubFont(popup)).toBeFocused();
  await press("ArrowDown");
  await untilRedrawn(popup, () => press("Space"));
  await expectInUse(font(popup, CASCADIA));
  await expect(font(popup, CASCADIA)).toBeFocused();
  await expect(inline(popup)).toBeEnabled();
  await press("ArrowRight");
  await expect(popup.getByRole("button", { name: `Remove ${CASCADIA}` })).toBeFocused();
  await press("Tab");
  await untilRedrawn(popup, () => press("Space"));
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
  // The ligature setting has a name too while it is unavailable.
  await named(9);
  await expect(popup.getByRole("group", { name: "Code fonts" })).toBeVisible();
  await expect(popup.getByRole("group", { name: "Font options" })).toBeVisible();
  await addButton(popup).click();
  await expect(installed(popup)).toHaveCount(1);
  await named(4);
  await expect(popup.getByRole("region", { name: "Add a code font" })).toBeVisible();
  await expect(search(popup)).toHaveAccessibleDescription("Only fonts installed on this computer can be used.");
});

test("tabs start on the themes, and arrow keys move between them", async ({ popup }) => {
  await expect(popup.getByRole("tabpanel", { name: "Themes" })).toBeVisible();
  await expect(popup.getByRole("tabpanel", { name: "Code fonts" })).toBeHidden();
  await tab(popup, "Themes").focus();
  for (const [key, name] of [["ArrowRight", "File icons"], ["ArrowRight", "Code fonts"], ["ArrowRight", "Themes"], ["ArrowLeft", "Code fonts"], ["ArrowLeft", "File icons"], ["End", "Code fonts"], ["Home", "Themes"]] as const) {
    await popup.keyboard.press(key);
    await expect(tab(popup, name)).toBeFocused();
    await expect(popup.getByRole("tabpanel", { name })).toBeVisible();
  }
});
