import type { Page } from "@playwright/test";
import { expect, EXTENSION_ID, launch, test } from "./extension";
import { background, DRACULA_PAGE, fakeGitHub, fixtureFile, GITHUB_LIGHT, LATTE_PAGE } from "./github";

const file = (popup: Page) => popup.getByLabel("Import theme…");
const theme = (popup: Page, name: string) => popup.getByRole("radio", { name });
const themeSwitch = (popup: Page) => popup.getByRole("switch", { name: "Theme GitHub" });
const status = (popup: Page) => popup.getByRole("status");
const json = (name: string, content: unknown) => ({
  name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(content)),
});

test("explains what to do before anything is imported", async ({ popup }) => {
  await expect(popup.getByText(/Choose a VS Code theme/)).toBeVisible();
  await expect(popup.getByRole("radio")).toHaveCount(0);
  await expect(file(popup)).toBeEnabled();
  await expect(status(popup)).toBeEmpty();
});

test("imports a package, lists its themes and activates the first", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("Imported 4 themes");
  await expect(popup.getByRole("listitem")).toHaveText([/Mocha.*Dark/, /Macchiato.*Dark/, /Frappé.*Dark/, /Latte.*Light/]);
  await expect(theme(popup, "Mocha")).toBeChecked();
  await expect(popup.getByText(/Choose a VS Code theme/)).toBeHidden();
});

test("previews the colors of every theme, including ones saved before previews existed", async ({ popup }) => {
  const colors = () => popup.locator(".preview").evaluateAll((tiles) =>
    tiles.map((tile) => [tile, ...tile.children].map((element) => getComputedStyle(element).backgroundColor)));

  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(popup.locator(".preview")).toHaveCount(4);
  const imported = await colors();
  expect(imported[0]).toEqual(["rgb(30, 30, 46)", "rgb(205, 214, 244)", "rgb(203, 166, 247)", "rgb(166, 227, 161)", "rgb(137, 180, 250)"]);
  expect(imported[3]![0]).toBe(LATTE_PAGE);
  expect(new Set(imported.map(String)).size).toBe(4);

  const saved = await popup.evaluate(() => chrome.storage.local.get());
  expect(JSON.stringify(saved)).not.toContain("preview");
  await popup.reload();
  await expect(popup.locator(".preview")).toHaveCount(4);
  expect(await colors()).toEqual(imported);
});

test("imports, switches, turns off and removes themes on an open GitHub page", async ({ context, popup }) => {
  await fakeGitHub(context);
  const page = await context.newPage();
  await page.goto("https://github.com/");
  // Playwright is slow to click in tabs that are in the background.
  await popup.bringToFront();
  const shows = (color: string) => expect.poll(() => background(page)).toBe(color);

  await file(popup).setInputFiles(fixtureFile("dracula"));
  await shows(DRACULA_PAGE);
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("Imported 4 themes");
  await expect(popup.getByRole("radio")).toHaveCount(6);
  await expect(popup.getByRole("radio", { name: "Dracula Theme Dark" })).toBeChecked();
  await shows(DRACULA_PAGE);

  await theme(popup, "Latte").check();
  await shows(LATTE_PAGE);

  await themeSwitch(popup).uncheck();
  await shows(GITHUB_LIGHT);
  await expect(theme(popup, "Latte")).toBeChecked();
  await themeSwitch(popup).check();
  await shows(LATTE_PAGE);

  await popup.getByRole("button", { name: "Remove Catppuccin Mocha" }).click();
  await expect(popup.getByRole("radio")).toHaveCount(5);
  await shows(LATTE_PAGE);
  await popup.getByRole("button", { name: "Remove Catppuccin Latte" }).click();
  await expect(status(popup)).toContainText("Removed Catppuccin Latte");
  await expect(popup.getByRole("radio", { checked: true })).toHaveCount(0);
  await shows(GITHUB_LIGHT);
});

test("importing while theming is off leaves it off", async ({ popup }) => {
  await themeSwitch(popup).uncheck();
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(popup.getByRole("radio")).toHaveCount(2);
  await expect(themeSwitch(popup)).not.toBeChecked();
  await expect(popup.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("the switch does not jump back when it is used right after choosing a theme", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(theme(popup, "Mocha")).toBeChecked();
  const seen = await popup.evaluate(async () => {
    const box = document.getElementById("enabled") as HTMLInputElement;
    document.querySelectorAll<HTMLInputElement>("input[type=radio]")[3]!.click();
    box.click();
    const states: boolean[] = [];
    for (let i = 0; i < 40; i++) {
      states.push(box.checked);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return states;
  });
  expect(new Set(seen)).toEqual(new Set([false]));
  await expect(theme(popup, "Latte")).toBeChecked();
});

test("importing the same package again updates it without duplicates", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").check();
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("Imported 4 themes");
  await expect(popup.getByRole("radio")).toHaveCount(4);
  await expect(theme(popup, "Latte")).toBeChecked();
});

test("reports skipped values, unusable files and unsupported types", async ({ popup }) => {
  const colors = { "editor.background": "#ffffff", a: "", b: "red" };
  await file(popup).setInputFiles(json("Mine.json", { colors }));
  await expect(status(popup)).toContainText("Imported Mine.");
  await expect(status(popup)).toContainText("Mine: 2 unusable values were skipped.");

  await file(popup).setInputFiles(json("settings.json", { version: 1 }));
  await expect(status(popup)).toContainText("not a color theme");
  await file(popup).setInputFiles({ name: "theme.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(status(popup)).toContainText("Choose a .vsix or .json file");
  await expect(popup.getByRole("radio")).toHaveCount(1);
});

test("says so when a theme cannot be saved, and keeps the library", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("dracula"));
  await expect(popup.getByRole("radio")).toHaveCount(2);
  await popup.evaluate(() => {
    chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded"));
  });
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("could not be saved");
  await popup.reload();
  await expect(popup.getByRole("radio")).toHaveCount(2);
});

test("shows theme names as plain text", async ({ popup }) => {
  const name = `<img src=x onerror="document.title='broken'">`;
  await file(popup).setInputFiles(json("x.json", { name, colors: { "editor.background": "#ffffff" } }));
  await expect(popup.getByRole("listitem")).toContainText(name);
  await expect(popup).toHaveTitle("Hubcoat");
});

test("makes no network requests", async ({ context, popup }) => {
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  await popup.reload();
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").check();
  await expect(theme(popup, "Latte")).toBeChecked();
  expect(requests.filter((url) => !url.startsWith(`chrome-extension://${EXTENSION_ID}/`))).toEqual([]);
});

test("can be used with only the keyboard", async ({ popup }) => {
  const press = (key: string) => popup.keyboard.press(key);
  const focused = () => popup.evaluate(() => {
    const active = document.activeElement as HTMLInputElement;
    return active.getAttribute("aria-label") ?? active.labels?.[0]?.textContent?.trim().replace(/\s+/g, " ");
  });

  // Set up well before the key press, because Playwright needs a moment to start intercepting.
  popup.on("filechooser", (chooser) => chooser.setFiles(fixtureFile("dracula")));

  await press("Tab");
  expect(await popup.evaluate(() => document.activeElement?.id)).toBe("themes-tab");
  await press("Tab");
  expect(await focused()).toBe("Theme GitHub");
  await press("Tab");
  expect(await focused()).toBe("Import theme…");
  await press("Enter");
  await expect(theme(popup, "Dracula Theme Dark")).toBeChecked();
  await expect.poll(focused).toBe("Import theme…");

  await press("Shift+Tab");
  expect(await focused()).toBe("Remove Dracula Theme Soft");
  await press("Shift+Tab");
  await press("Shift+Tab");
  expect(await focused()).toMatch(/^Dracula Theme\s*Dark$/);
  await press("ArrowDown");
  await expect(theme(popup, "Soft")).toBeChecked();
  await expect.poll(focused).toMatch(/Soft/);

  await press("Tab");
  expect(await focused()).toBe("Remove Dracula Theme Soft");
  await press("Enter");
  await expect(popup.getByRole("radio")).toHaveCount(1);
  await expect.poll(focused).toBe("Import theme…");

  await press("Shift+Tab");
  await press("Shift+Tab");
  await press("Shift+Tab");
  expect(await focused()).toBe("Theme GitHub");
  await press("Space");
  await expect(themeSwitch(popup)).not.toBeChecked();
});

test("every control has a name", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(popup.getByRole("radio")).toHaveCount(4);
  const controls = await popup.locator("input:visible, button:visible").all();
  expect(controls).toHaveLength(12);
  for (const control of controls) await expect(control).toHaveAccessibleName(/\w/);
  await expect(popup.getByRole("group", { name: "Themes" })).toBeVisible();
  await expect(popup.getByRole("button", { name: "Remove Catppuccin Latte" })).toBeVisible();
});

test("keeps themes, the choice and the switch after the browser restarts", async ({}, testInfo) => {
  const profile = testInfo.outputPath("profile");
  const open = async () => {
    const context = await launch(profile);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${EXTENSION_ID}/popup.html`);
    return { context, popup };
  };

  const before = await open();
  await file(before.popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(before.popup, "Latte").check();
  await themeSwitch(before.popup).uncheck();
  // The switch moves right away, but the browser must not close before the change is saved.
  const enabled = () => before.popup.evaluate(async () => (await chrome.storage.local.get<{ state: { enabled: boolean } }>("state")).state.enabled);
  await expect.poll(enabled).toBe(false);
  await before.context.close();

  const after = await open();
  await expect(after.popup.getByRole("radio")).toHaveCount(4);
  await expect(theme(after.popup, "Latte")).toBeChecked();
  await expect(themeSwitch(after.popup)).not.toBeChecked();
  await after.context.close();
});
