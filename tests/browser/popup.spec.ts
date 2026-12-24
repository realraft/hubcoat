import type { Page } from "@playwright/test";
import { expect, EXTENSION_ID, launch, test } from "./extension";
import { activeThemes, background, DRACULA_PAGE, fakeGitHub, fixtureFile, GITHUB_LIGHT, LATTE_PAGE, theme, themes } from "./github";

const file = (popup: Page) => popup.getByLabel("Import theme…");
const status = (popup: Page) => popup.getByRole("status");
const json = (name: string, content: unknown) => ({
  name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(content)),
});

test("explains what to do before anything is imported", async ({ popup }) => {
  await expect(popup.getByText(/Choose a VS Code theme/)).toBeVisible();
  await expect(themes(popup)).toHaveCount(0);
  await expect(file(popup)).toBeEnabled();
  await expect(status(popup)).toBeEmpty();
});

test("imports a package, lists its themes and activates the first", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("Imported 4 themes");
  await expect(popup.getByRole("listitem")).toHaveText([/Mocha.*Dark/, /Macchiato.*Dark/, /Frappé.*Dark/, /Latte.*Light/]);
  await expect(theme(popup, "Mocha")).toHaveAttribute("aria-pressed", "true");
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
  await expect(themes(popup)).toHaveCount(6);
  await expect(theme(popup, "Dracula Theme Dark")).toHaveAttribute("aria-pressed", "true");
  await shows(DRACULA_PAGE);

  await theme(popup, "Latte").click();
  await shows(LATTE_PAGE);

  await theme(popup, "Latte").click();
  await shows(GITHUB_LIGHT);
  await expect(status(popup)).toHaveText("GitHub uses its own colors.");
  await expect(activeThemes(popup)).toHaveCount(0);
  await expect(themes(popup)).toHaveCount(6);
  await theme(popup, "Latte").click();
  await shows(LATTE_PAGE);
  await expect(activeThemes(popup)).toHaveCount(1);

  await popup.getByRole("button", { name: "Remove Catppuccin Mocha" }).click();
  await expect(themes(popup)).toHaveCount(5);
  await shows(LATTE_PAGE);
  await popup.getByRole("button", { name: "Remove Catppuccin Latte" }).click();
  await expect(status(popup)).toContainText("Removed Catppuccin Latte");
  await expect(activeThemes(popup)).toHaveCount(0);
  await shows(GITHUB_LIGHT);
});

test("two quick clicks turn a theme on and off again, without flickering", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(theme(popup, "Mocha")).toHaveAttribute("aria-pressed", "true");
  const seen = await popup.evaluate(async () => {
    const latte = () => document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")[3]!;
    latte().click();
    latte().click();
    const states: number[] = [];
    for (let i = 0; i < 40; i++) {
      states.push(document.querySelectorAll("[aria-pressed=true]").length);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return states;
  });
  expect(new Set(seen)).toEqual(new Set([0]));
  await popup.reload();
  await expect(themes(popup)).toHaveCount(4);
  await expect(activeThemes(popup)).toHaveCount(0);
});

test("importing the same package again updates it without duplicates", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(status(popup)).toContainText("Imported 4 themes");
  await expect(themes(popup)).toHaveCount(4);
  await expect(theme(popup, "Latte")).toHaveAttribute("aria-pressed", "true");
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
  await expect(themes(popup)).toHaveCount(1);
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
  await expect(popup.getByRole("listitem")).toContainText(name);
  await expect(popup).toHaveTitle("Hubcoat");
});

test("makes no network requests", async ({ context, popup }) => {
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  await popup.reload();
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(popup, "Latte").click();
  await expect(theme(popup, "Latte")).toHaveAttribute("aria-pressed", "true");
  expect(requests.filter((url) => !url.startsWith(`chrome-extension://${EXTENSION_ID}/`))).toEqual([]);
});

test("can be used with only the keyboard", async ({ popup }) => {
  const press = (key: string) => popup.keyboard.press(key);
  const focused = () => popup.evaluate(() => {
    const active = document.activeElement as HTMLInputElement;
    return active.getAttribute("aria-label") ?? (active.labels?.[0] ?? active).textContent?.trim().replace(/\s+/g, " ");
  });

  // Set up well before the key press, because Playwright needs a moment to start intercepting.
  popup.on("filechooser", (chooser) => chooser.setFiles(fixtureFile("dracula")));

  await press("Tab");
  expect(await focused()).toBe("Themes");
  await press("Tab");
  expect(await focused()).toBe("Import theme…");
  await press("Enter");
  await expect(theme(popup, "Dracula Theme Dark")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(focused).toBe("Import theme…");

  await press("Shift+Tab");
  expect(await focused()).toBe("Remove Dracula Theme Soft");
  await press("Shift+Tab");
  expect(await focused()).toBe("Dracula Theme SoftDark");
  await press("Enter");
  await expect(theme(popup, "Soft")).toHaveAttribute("aria-pressed", "true");
  await expect(activeThemes(popup)).toHaveCount(1);
  await expect.poll(focused).toBe("Dracula Theme SoftDark");

  await press("Tab");
  expect(await focused()).toBe("Remove Dracula Theme Soft");
  await press("Enter");
  await expect(themes(popup)).toHaveCount(1);
  await expect.poll(focused).toBe("Import theme…");

  await press("Shift+Tab");
  await press("Shift+Tab");
  expect(await focused()).toBe("Dracula ThemeDark");
  await press("Space");
  await expect(activeThemes(popup)).toHaveCount(1);
  await press("Space");
  await expect(activeThemes(popup)).toHaveCount(0);
  await expect.poll(focused).toBe("Dracula ThemeDark");
});

test("every control has a name", async ({ popup }) => {
  await file(popup).setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  const controls = await popup.locator("input:visible, button:visible").all();
  expect(controls).toHaveLength(11);
  for (const control of controls) await expect(control).toHaveAccessibleName(/\w/);
  await expect(popup.getByRole("group", { name: "Themes" })).toBeVisible();
  await expect(popup.getByRole("button", { name: "Remove Catppuccin Latte" })).toBeVisible();
});

test("keeps themes and the one in use, or none, after the browser restarts", async ({}, testInfo) => {
  const profile = testInfo.outputPath("profile");
  const open = async () => {
    const context = await launch(profile);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${EXTENSION_ID}/popup.html`);
    return { context, popup };
  };

  const before = await open();
  await file(before.popup).setInputFiles(fixtureFile("catppuccin"));
  await theme(before.popup, "Latte").click();
  // The click shows right away, but the browser must not close before it is saved.
  const saved = (popup: Page) => popup.evaluate(async () => (await chrome.storage.local.get<{ state: { activeId: string | null } }>("state")).state.activeId);
  await expect.poll(() => saved(before.popup)).toContain("latte");
  await before.context.close();

  const after = await open();
  await expect(themes(after.popup)).toHaveCount(4);
  await expect(theme(after.popup, "Latte")).toHaveAttribute("aria-pressed", "true");
  await theme(after.popup, "Latte").click();
  await expect.poll(() => saved(after.popup)).toBeNull();
  await after.context.close();

  const last = await open();
  await expect(themes(last.popup)).toHaveCount(4);
  await expect(activeThemes(last.popup)).toHaveCount(0);
  await last.context.close();
});
