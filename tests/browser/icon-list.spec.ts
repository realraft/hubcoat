import type { Page } from "@playwright/test";
import { iconFile, svg, vsixFile } from "../unit/helpers";
import { expect, openProfile, test } from "./extension";
import { expectInUse, fixtureFile, githubColors, status, tab, theme, themes, untilRedrawn } from "./github";

const packs = (popup: Page) => popup.locator("#icon-packs .use:not(#github-icons)");
const pack = (popup: Page, name: string) => packs(popup).and(popup.getByRole("button", { name, exact: true }));
const githubIcons = (popup: Page) => popup.locator("#github-icons");
const importButton = (popup: Page) => popup.getByRole("button", { name: "Import icons…" });
const inChanges = (popup: Page) => popup.getByRole("checkbox", { name: "Use in pull requests and commits" });
const atEnd = (popup: Page) => popup.getByRole("checkbox", { name: "Show + and − at the end of the row" });
const choose = async (popup: Page, ...files: (File | ReturnType<typeof fixtureFile>)[]) =>
  popup.locator("#file").setInputFiles(await Promise.all(files.map(async (file) => file instanceof File
    ? { name: file.name, mimeType: "application/octet-stream", buffer: Buffer.from(await file.arrayBuffer()) } : file)));

const ICONS = { iconDefinitions: { a: { iconPath: "a.svg" } }, file: "a" };
const COLORS = { colors: { "editor.background": "#ffffff" } };
const PICTURE = { "icons/a.svg": svg() };
const both = () => vsixFile([{ label: "My colors", path: "colors.json" }], { "colors.json": COLORS, "icons/both.json": ICONS, ...PICTURE }, [{ label: "My icons", path: "icons/both.json" }]);

test("starts with GitHub's icons, and explains what can be imported", async ({ popup }) => {
  await tab(popup, "File icons").click();
  await expect(popup.locator("#icon-packs li")).toHaveText(["Octicons GitHub default"]);
  await expectInUse(githubIcons(popup));
  await expect(popup.getByText("Import a VS Code file icon theme")).toBeVisible();
  await expect(importButton(popup)).toBeEnabled();
  await expect(popup.locator("#icon-packs li button")).toHaveCount(1);
  // One folder, and the same icon for all files.
  const icons = await popup.locator("#github-icons svg").evaluateAll((all) => all.map((icon) => icon.innerHTML));
  expect([icons.length, new Set(icons).size, new Set(icons.slice(1)).size]).toEqual([4, 2, 1]);
});

test("imports, chooses and removes packs, listed by name", async ({ popup }) => {
  await tab(popup, "File icons").click();
  await choose(popup, fixtureFile("catppuccin-icons"));
  await expect(popup.locator("#icon-packs .name")).toHaveText(["Octicons", "Catppuccin Frappé", "Catppuccin Latte", "Catppuccin Macchiato", "Catppuccin Mocha"]);
  await expectInUse(githubIcons(popup));
  await expect(status(popup)).toBeEmpty();
  await expect(pack(popup, "Catppuccin Frappé")).toBeFocused();
  await expect(popup.getByText("Import a VS Code file icon theme")).toBeHidden();

  await pack(popup, "Catppuccin Latte").click();
  await expectInUse(pack(popup, "Catppuccin Latte"));
  await choose(popup, fixtureFile("material-icons"));
  await expect(packs(popup)).toHaveCount(5);
  await expectInUse(pack(popup, "Catppuccin Latte"));
  await choose(popup, fixtureFile("material-icons"));
  await expect(pack(popup, "Material Icon Theme")).toBeFocused();
  await expect(packs(popup)).toHaveCount(5);

  await popup.getByRole("button", { name: "Remove Material Icon Theme" }).click();
  await expect(packs(popup)).toHaveCount(4);
  await expectInUse(pack(popup, "Catppuccin Latte"));
  await popup.getByRole("button", { name: "Remove Catppuccin Latte" }).click();
  await expectInUse(githubIcons(popup));
  const saved = await popup.evaluate(async () => Object.keys(await chrome.storage.local.get()).filter((key) => key.startsWith("icons:")));
  expect(saved).toHaveLength(3);
});

test("previews the same four icons of every pack, for the popup's light or dark look", async ({ popup }) => {
  await choose(popup, fixtureFile("catppuccin-icons"));
  await expect(packs(popup)).toHaveCount(4);
  const previews = await popup.locator("#icon-packs li:not(:first-child) .icons").evaluateAll((all) => all.map((each) => [...each.querySelectorAll("img")].map((image) => image.src)));
  for (const preview of previews) expect(new Set(preview).size).toBe(4);
  expect(new Set(previews.map(String)).size).toBeGreaterThan(1);
  const drawn = await popup.locator("#icon-packs img").evaluateAll((all) => all.map((image) => (image as HTMLImageElement).naturalWidth));
  expect(drawn).not.toContain(0);

  await popup.emulateMedia({ colorScheme: "light" });
  const light = { ...ICONS, iconDefinitions: { a: { iconPath: "a.svg" }, light: { iconPath: "light.svg" } }, light: { file: "light" } };
  await choose(popup, iconFile(light, { ...PICTURE, "icons/light.svg": svg("<!-- light -->") }));
  const files = popup.locator("#icon-packs li", { hasText: "Mine" }).locator("img");
  await expect(files).toHaveCount(3);
  await expect(files.first()).toHaveAttribute("src", /light/);
  // It has no icon for folders, so GitHub's stays.
  await expect(popup.locator("#icon-packs li", { hasText: "Mine" }).locator("svg.octicon")).toHaveCount(1);
  await choose(popup, fixtureFile("dracula"));
  await theme(popup, "Dracula Theme, Dark").click();
  await tab(popup, "File icons").click();
  await expect(files.first()).not.toHaveAttribute("src", /light/);
});

test("the settings show what they change, beside what they do not change", async ({ popup }) => {
  /** What each file in a half of the preview has, from left to right. */
  const half = (id: string) => popup.locator(`#${id} > div`).evaluateAll((files) => files.map((file) => [...file.children].map((part) =>
    part.matches("img") ? "pack" : part.matches(".sign") ? "sign" : part.matches("svg") ? `GitHub ${part.querySelector("path")!.getAttribute("d")!.length}` : part.textContent)));
  const inRepository = () => half("icons-in-repository");
  const inPullRequest = () => half("icons-in-pull-request");
  const usual = [["pack", "index.js"], ["pack", "README.md"]];
  await tab(popup, "File icons").click();
  for (const box of [inChanges(popup), atEnd(popup)]) await expect(box).toBeDisabled();
  await expect(inChanges(popup)).toBeChecked();
  await expect(atEnd(popup)).not.toBeChecked();
  const github = { repository: await inRepository(), pullRequest: await inPullRequest() };
  // The same icon for both files in a repository, and one for each change in a pull request.
  const icons = [...github.repository, ...github.pullRequest].map(([icon]) => icon);
  expect(icons).toEqual([expect.stringContaining("GitHub"), icons[0], expect.stringContaining("GitHub"), expect.stringContaining("GitHub")]);
  expect(new Set(icons).size).toBe(3);

  await choose(popup, fixtureFile("material-icons"));
  await expect(packs(popup)).toHaveCount(1);
  await untilRedrawn(popup, () => pack(popup, "Material Icon Theme").click());
  await expectInUse(pack(popup, "Material Icon Theme"));
  expect(await inRepository()).toEqual(usual);
  expect(await inPullRequest()).toEqual([["pack", "sign", "index.js"], ["pack", "sign", "README.md"]]);
  await atEnd(popup).check();
  await expect.poll(inPullRequest).toEqual([["pack", "index.js", "sign"], ["pack", "README.md", "sign"]]);
  await inChanges(popup).uncheck();
  await expect.poll(inPullRequest).toEqual(github.pullRequest);
  expect(await inRepository()).toEqual(usual);
  await expect(atEnd(popup)).toBeDisabled();
  await expect(atEnd(popup)).toBeChecked();

  await popup.reload();
  await tab(popup, "File icons").click();
  await expect(inChanges(popup)).not.toBeChecked();
  await expect(inChanges(popup)).toBeEnabled();
  await inChanges(popup).check();
  await expect(atEnd(popup)).toBeEnabled();
  await expect(atEnd(popup)).toBeChecked();

  await githubIcons(popup).click();
  await expect.poll(inRepository).toEqual(github.repository);
  expect(await inPullRequest()).toEqual(github.pullRequest);
  for (const box of [inChanges(popup), atEnd(popup)]) await expect(box).toBeDisabled();
});

test("the settings fit in the popup, however many packs there are", async ({ popup }) => {
  await popup.setViewportSize({ width: 400, height: 440 });
  const button = () => popup.locator("button:visible", { hasText: "Import" }).boundingBox();
  const fits = async () => {
    expect(await popup.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([400, 440]);
    for (const part of [inChanges(popup), atEnd(popup), popup.locator("#icon-sample"), importButton(popup)]) await expect(part).toBeInViewport({ ratio: 1 });
  };
  const place = await button();
  await tab(popup, "File icons").click();
  await fits();
  expect(await button()).toEqual(place);
  await choose(popup, fixtureFile("catppuccin-icons"));
  await expect(packs(popup)).toHaveCount(4);
  await choose(popup, fixtureFile("material-icons"));
  await expect(packs(popup)).toHaveCount(5);
  await expect(pack(popup, "Material Icon Theme")).toBeInViewport({ ratio: 1 });
  await fits();
  expect(await button()).toEqual(place);
});

test("whatever a file has is imported from any tab, and the popup shows where it went", async ({ popup }) => {
  const selected = (name: string) => expect(tab(popup, name)).toHaveAttribute("aria-selected", "true");
  await choose(popup, iconFile(ICONS, PICTURE));
  await selected("File icons");
  await expect(pack(popup, "Mine")).toBeFocused();
  await expectInUse(githubIcons(popup));

  await choose(popup, fixtureFile("dracula"));
  await selected("Themes");
  await expect(theme(popup, "Dracula Theme, Dark")).toBeFocused();
  await expectInUse(githubColors(popup));

  // With both, it stays on the open tab.
  for (const name of ["Themes", "File icons"]) {
    await tab(popup, name).click();
    await choose(popup, both());
    await selected(name);
    await expect(themes(popup)).toHaveCount(3);
    await expect(packs(popup)).toHaveCount(2);
  }
  // Also if they are in different files.
  await choose(popup, fixtureFile("catppuccin"), fixtureFile("material-icons"));
  await expect(themes(popup)).toHaveCount(7);
  await expect(packs(popup)).toHaveCount(3);
  await selected("File icons");
  await expect(pack(popup, "Material Icon Theme")).toBeFocused();
  await expect(status(popup)).toBeEmpty();
});

test("says what was left out, what is not supported, and when there is no space left", async ({ popup }) => {
  const missing = { iconPath: "missing.svg" };
  await choose(popup, iconFile({ iconDefinitions: { ...ICONS.iconDefinitions, b: missing }, file: "a", folder: "b" }, PICTURE));
  await expect(status(popup)).toHaveText("Mine: 1 icon was left out, because the pictures cannot be used.");
  await expect(tab(popup, "File icons")).toHaveAttribute("aria-selected", "true");
  await pack(popup, "Mine").click();
  await expectInUse(pack(popup, "Mine"));
  await choose(popup, iconFile({ iconDefinitions: { a: { fontCharacter: "x" } }, file: "a" }, {}));
  await expect(status(popup)).toHaveText(/^Mine was not imported\. It draws its icons with a font/);
  await expect(packs(popup)).toHaveCount(1);
  await choose(popup, vsixFile(undefined));
  await expect(status(popup)).toHaveText("This package contains no color themes or file icons.");

  // Nearly fills what the browser allows, so that this is its own error.
  await popup.evaluate(async () => {
    const free = chrome.storage.local.QUOTA_BYTES - (await chrome.storage.local.getBytesInUse());
    await chrome.storage.local.set({ filler: "x".repeat(free - 100_000) });
  });
  await choose(popup, fixtureFile("material-icons"));
  await expect(status(popup)).toHaveText(/^Your changes.*no space left.*Remove a theme or icon pack first/);
  await expect(packs(popup)).toHaveCount(1);
  // What does fit is kept.
  await choose(popup, fixtureFile("material-icons"), both());
  await expect(packs(popup)).toHaveCount(2);
  await expect(status(popup)).toHaveText(/^material-icons\.vsix: .*no space left/);
  await popup.reload();
  await tab(popup, "File icons").click();
  await expectInUse(pack(popup, "Mine"));
});

test("can be used with only the keyboard, and every control has a name", async ({ popup }) => {
  const press = (key: string) => popup.keyboard.press(key);
  popup.on("filechooser", (chooser) => chooser.setFiles(fixtureFile("catppuccin-icons")));
  await tab(popup, "Themes").focus();
  await press("ArrowRight");
  await press("Tab");
  await expect(githubIcons(popup)).toBeFocused();
  await press("Tab");
  await expect(importButton(popup)).toBeFocused();
  await press("Enter");
  await expect(pack(popup, "Catppuccin Frappé")).toBeFocused();
  await press("End");
  await untilRedrawn(popup, () => press("Enter"));
  await expectInUse(pack(popup, "Catppuccin Mocha"));
  await expect(pack(popup, "Catppuccin Mocha")).toBeFocused();
  // Past the two settings, which are only reached while a pack is in use.
  for (let stop = 0; stop < 3; stop++) await press("Tab");
  await expect(importButton(popup)).toBeFocused();
  for (let stop = 0; stop < 3; stop++) await press("Shift+Tab");
  await expect(pack(popup, "Catppuccin Mocha")).toBeFocused();
  await press("ArrowRight");
  await press("Enter");
  await expect(packs(popup)).toHaveCount(3);
  // It was the last one, so the one before gets the focus.
  await expect(popup.getByRole("button", { name: "Remove Catppuccin Macchiato" })).toBeFocused();
  // The pack in use is gone, so the settings are grayed out and skipped.
  await press("Tab");
  await expect(importButton(popup)).toBeFocused();
  await press("Shift+Tab");
  await expect(githubIcons(popup)).toBeFocused();
  await press("End");
  await untilRedrawn(popup, () => press("Space"));
  await expectInUse(pack(popup, "Catppuccin Macchiato"));
  await expect(pack(popup, "Catppuccin Macchiato")).toBeFocused();
  await press("Tab");
  await expect(inChanges(popup)).toBeFocused();
  await press("Tab");
  await expect(atEnd(popup)).toBeFocused();
  await untilRedrawn(popup, () => press("Space"));
  await expect(atEnd(popup)).toBeChecked();
  await expect(atEnd(popup)).toBeFocused();
  // Focus goes to the row that takes the place of a removed one.
  await popup.getByRole("button", { name: "Remove Catppuccin Frappé" }).focus();
  await press("Enter");
  await expect(popup.getByRole("button", { name: "Remove Catppuccin Latte" })).toBeFocused();

  const controls = await popup.locator("input:visible, button:visible").all();
  expect(controls).toHaveLength(11);
  for (const control of controls) await expect(control).toHaveAccessibleName(/\w/);
  await expect(githubIcons(popup)).toHaveAccessibleName("Octicons, GitHub default");
  await expect(popup.getByRole("group", { name: "File icons" })).toBeVisible();
});

test("themes and icons are independent, and both stay after the browser restarts", async ({}, testInfo) => {
  const profile = testInfo.outputPath("profile");
  const before = await openProfile(profile);
  await choose(before.popup, fixtureFile("catppuccin-icons"));
  await pack(before.popup, "Catppuccin Mocha").click();
  await choose(before.popup, fixtureFile("dracula"));
  await theme(before.popup, "Dracula Theme, Dark").click();
  await expectInUse(theme(before.popup, "Dracula Theme, Dark"));
  await popupThemeOff(before.popup);
  await tab(before.popup, "File icons").click();
  await expectInUse(pack(before.popup, "Catppuccin Mocha"));
  await pack(before.popup, "Catppuccin Latte").click();
  await expect.poll(() => before.popup.evaluate(async () => (await chrome.storage.local.get<{ iconPackId: string }>("iconPackId")).iconPackId)).toContain("latte");
  await atEnd(before.popup).check();
  await inChanges(before.popup).uncheck();
  await expect.poll(() => before.popup.evaluate(async () => (await chrome.storage.local.get("iconSettings")).iconSettings)).toEqual({ changedFiles: false, signAtEnd: true });
  await before.context.close();

  const after = await openProfile(profile);
  await expect(after.popup.locator("#github-colors")).toHaveAttribute("aria-current", "true");
  await tab(after.popup, "File icons").click();
  await expect(packs(after.popup)).toHaveCount(4);
  await expectInUse(pack(after.popup, "Catppuccin Latte"));
  await expect(inChanges(after.popup)).not.toBeChecked();
  await expect(atEnd(after.popup)).toBeChecked();
  await after.context.close();
});

async function popupThemeOff(popup: Page): Promise<void> {
  await popup.locator("#github-colors").click();
  await expectInUse(popup.locator("#github-colors"));
}
