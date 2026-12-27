import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./extension";
import { expectInUse, fixtureFile, listFonts, theme, themes, untilRedrawn } from "./github";

const FONTS = ["Arial", "Consolas", "Courier New", "Georgia"];

/** Imports five themes and five icon packs, and pretends that these fonts are installed, the second and third with a fixed width. */
async function fill(popup: Page): Promise<void> {
  for (const name of ["catppuccin", "catppuccin-icons"] as const) await popup.locator("#file").setInputFiles(fixtureFile(name));
  await expect(popup.locator("#icon-packs li")).toHaveCount(5);
  await popup.evaluate(async (names) => {
    const { state } = await chrome.storage.local.get<{ state: { fonts: string[] } }>("state");
    await chrome.storage.local.set({ state: { ...state, fonts: names } });
  }, FONTS);
  await listFonts(popup, FONTS);
}

const LISTS = [["Themes", "themes"], ["File icons", "icon-packs"], ["Code fonts", "fonts"]] as const;

for (const [tab, id] of LISTS) {
  test(`${tab}: the list is one stop, and the arrow keys move in it without choosing`, async ({ popup }) => {
    await fill(popup);
    await popup.reload();
    await popup.getByRole("tab", { name: tab }).click();
    const list = popup.locator(`#${id}`);
    const items = list.locator(".use");
    await untilRedrawn(popup, () => items.nth(2).click());
    await expectInUse(items.nth(2));
    await popup.getByRole("tab", { name: tab }).focus();
    const saved = () => popup.evaluate(() => chrome.storage.local.get());
    const before = await saved();
    const inUse = list.locator("[aria-current=true]");
    const press = async (key: string, index: number) => {
      await popup.keyboard.press(key);
      await expect(items.nth(index)).toBeFocused();
      await expect(items.nth(index)).toBeInViewport({ ratio: 1 });
    };

    await press("Tab", 2);
    await press("Home", 0);
    await press("ArrowUp", 0);
    await press("ArrowDown", 1);
    await press("End", 4);
    await press("ArrowDown", 4);
    await press("ArrowUp", 3);
    const remove = list.locator("li").nth(3).locator(".remove");
    for (const key of ["ArrowRight", "ArrowRight"]) {
      await popup.keyboard.press(key);
      await expect(remove).toBeFocused();
    }
    await press("ArrowLeft", 3);
    await press("ArrowLeft", 3);
    await popup.keyboard.press("ArrowRight");
    await press("ArrowDown", 4);
    // The browser goes back or forward with these.
    await popup.keyboard.press("Alt+ArrowUp");
    await expect(items.nth(4)).toBeFocused();

    // The next stops are outside the list, and coming back starts at the item in use.
    await popup.keyboard.press("Tab");
    expect(await list.evaluate((element) => element.contains(document.activeElement))).toBe(false);
    await popup.keyboard.press("Shift+Tab");
    await expect(inUse).toBeFocused();
    await popup.keyboard.press("End");
    await popup.keyboard.press("Shift+Tab");
    await expect(popup.getByRole("tab", { name: tab })).toBeFocused();
    await popup.keyboard.press("Tab");
    await expect(inUse).toBeFocused();
    expect(await saved()).toEqual(before);

    // Every item can still be reached by Tab only once after a change.
    await popup.keyboard.press("End");
    await popup.keyboard.press("Enter");
    await expectInUse(items.nth(4));
    await expect(items.nth(4)).toBeFocused();
    await expect(list.locator('[tabindex="0"]')).toHaveCount(1);
  });
}

test("the list of installed fonts is one stop, and skips the fonts that a search hides", async ({ popup }) => {
  await listFonts(popup, Array.from({ length: 12 }, (_, index) => `${index % 2 ? "Odd" : "Even"} ${index}`));
  // Made-up fonts are not really installed, so they are drawn by one that is.
  await popup.evaluate(async () => {
    for (let index = 0; index < 12; index++) {
      const font = new FontFace(`${index % 2 ? "Odd" : "Even"} ${index}`, "local(Arial), local('Liberation Sans'), local('DejaVu Sans')");
      document.fonts.add(await font.load());
    }
  });
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  await popup.getByRole("checkbox", { name: "Only show fixed-width fonts" }).uncheck();
  const shown = popup.locator("#installed button:visible");
  await expect(shown).toHaveCount(12);
  await popup.getByRole("searchbox").fill("odd");
  await expect(shown).toHaveCount(6);
  await popup.keyboard.press("Tab");
  await popup.keyboard.press("Tab");
  for (const [key, index] of [["", 0], ["ArrowDown", 1], ["End", 5], ["ArrowRight", 5], ["ArrowUp", 4], ["Home", 0]] as const) {
    if (key) await popup.keyboard.press(key);
    await expect(shown.nth(index)).toBeFocused();
    await expect(shown.nth(index)).toBeInViewport({ ratio: 1 });
  }
  await popup.keyboard.press("Shift+Tab");
  await expect(popup.getByRole("checkbox", { name: "Only show fixed-width fonts" })).toBeFocused();
});

test("a screen reader finds one thing in each row to choose it, and one to remove it", async ({ popup }) => {
  await fill(popup);
  await popup.getByRole("tab", { name: "Themes" }).click();
  await popup.locator("#themes .use").nth(2).click();
  await popup.getByLabel("Switch with my system's light and dark mode").check();
  const session = await popup.context().newCDPSession(popup);
  /** Everything that a screen reader finds in the list, with its name and description. */
  const inList = async () => {
    const { nodes } = await session.send("Accessibility.getFullAXTree");
    const inside = (id: string): string[] => {
      const { childIds = [], ignored, role, name, description } = nodes.find(({ nodeId }) => nodeId === id)!;
      const text = [role, name, description].map((part) => part?.value).filter(Boolean).join(" ");
      return [...(ignored ? [] : [text]), ...childIds.flatMap(inside)];
    };
    return inside(nodes.find(({ role, name }) => role?.value === "group" && !name?.value.endsWith("options"))!.nodeId).slice(1);
  };
  const row = (label: string) => [`button ${label}`, `button Remove ${label.split(",")[0]}`];

  await expect.poll(async () => (await inList()).slice(0, 5)).toEqual(["button Primer, GitHub default", ...row("Catppuccin Frappé, Dark"), ...row("Catppuccin Latte, Used in light mode, Light")]);
  await popup.getByRole("tab", { name: "File icons" }).click();
  expect((await inList()).slice(0, 3)).toEqual(["button Octicons, GitHub default", ...row("Catppuccin Frappé")]);
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  expect((await inList()).slice(-2)).toEqual([expect.stringMatching(/^button Georgia/), "button Remove Georgia"]);
  await popup.getByRole("button", { name: "Remove Arial" }).click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  await popup.getByRole("checkbox", { name: "Only show fixed-width fonts" }).uncheck();
  // Which of the fonts there are depends on the computer.
  await expect(popup.locator("#installed").getByText("Arial")).toBeVisible();
  const offered = await popup.locator("#installed li:not([hidden])").allTextContents();
  await expect.poll(inList).toEqual(offered.map((name) => `button ${name}`));
});

test("the focus stays in the list when an item is removed, or a change cannot be saved", async ({ popup }) => {
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  const remove = (name: string) => popup.getByRole("button", { name: `Remove Catppuccin ${name}` });
  await remove("Latte").focus();
  await popup.keyboard.press("Enter");
  await expect(remove("Macchiato")).toBeFocused();
  await popup.keyboard.press("End");
  await popup.keyboard.press("ArrowRight");
  await popup.keyboard.press("Enter");
  await expect(themes(popup)).toHaveCount(2);
  await expect(remove("Macchiato")).toBeFocused();

  await popup.evaluate(() => { chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded")); });
  await popup.keyboard.press("Enter");
  await expect(popup.locator("#status")).toContainText("could not be saved");
  await expect(remove("Macchiato")).toBeFocused();
  await popup.keyboard.press("ArrowUp");
  await popup.keyboard.press("Enter");
  await expect(popup.locator("#status")).toContainText("could not be saved");
  await expect(theme(popup, "Catppuccin Frappé")).toBeFocused();
});

/** Everything that a screen reader is told in the meantime, without the pauses in between. */
async function record(popup: Page): Promise<() => Promise<string[]>> {
  await popup.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    for (const region of document.querySelectorAll("[role=status]")) {
      new MutationObserver(() => { if (region.textContent) said.push(region.textContent); }).observe(region, { childList: true, characterData: true, subtree: true });
    }
  });
  return () => popup.evaluate(() => (window as unknown as { said: string[] }).said);
}

test("goes to what was imported, says what was removed, and shows nothing for it", async ({ popup }) => {
  const said = await record(popup);
  popup.once("filechooser", (chooser) => chooser.setFiles(fixtureFile("dracula")));
  await popup.getByRole("button", { name: "Import themes…" }).click();
  await expect(themes(popup)).toHaveCount(2);
  await expect(theme(popup, "Dracula Theme, Dark")).toBeFocused();
  // Without an outline, because the mouse was used last.
  expect(await popup.evaluate(() => document.activeElement!.matches(":focus-visible"))).toBe(false);
  await popup.getByRole("button", { name: "Remove Dracula Theme Soft" }).click();
  await expect.poll(said).toEqual(["Removed Dracula Theme Soft"]);
  await expect(popup.locator("#status")).toBeEmpty();
  await expect(popup.locator("#announcement")).toHaveCSS("clip-path", "inset(50%)");

  // It is not said when it did not happen.
  await popup.evaluate(() => { chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded")); });
  await popup.getByRole("button", { name: "Remove Dracula Theme" }).click();
  await expect.poll(async () => (await said()).length).toBe(2);
  expect((await said())[1]).toContain("could not be saved");
});

test("says how many fonts a search found, once the user stops typing", async ({ popup }) => {
  const names = ["Odd 1", "Odd 2", "Even 3"];
  await listFonts(popup, names);
  await popup.evaluate((names) => {
    for (const name of names) document.fonts.add(new FontFace(name, "local(Arial), local('Liberation Sans'), local('DejaVu Sans')"));
  }, names);
  await popup.evaluate(() => Promise.all([...document.fonts].map((font) => font.load())));
  await popup.getByRole("tab", { name: "Code fonts" }).click();
  await popup.getByRole("button", { name: "Add font…" }).click();
  await popup.getByRole("checkbox", { name: "Only show fixed-width fonts" }).uncheck();
  await expect(popup.locator("#installed button:visible")).toHaveCount(3);
  await expect(popup.locator("#announcement")).toHaveText("3 fonts found");

  const said = await record(popup);
  await popup.getByRole("searchbox").focus();
  await popup.keyboard.type("odd", { delay: 60 });
  await expect.poll(said).toEqual(["2 fonts found"]);
  await popup.keyboard.type(" 2");
  await expect.poll(said).toEqual(["2 fonts found", "1 font found"]);
  await popup.keyboard.type("xyz", { delay: 60 });
  await popup.waitForTimeout(700);
  expect(await said()).toEqual(["2 fonts found", "1 font found", expect.stringContaining("No installed font has this name")]);
});

test("with the browser zoomed to 200%, the popup only scrolls down, and everything can be reached", async ({ popup }) => {
  await fill(popup);
  await popup.reload();
  // Browsers make a popup at most 800 by 600 pixels large.
  await popup.setViewportSize({ width: 400, height: 300 });
  for (const [tab, id] of LISTS) {
    await popup.getByRole("tab", { name: tab }).click();
    const page = await popup.evaluate(() => ({ clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth, down: document.documentElement.scrollHeight > innerHeight }));
    expect(page).toEqual({ clientWidth: 388, scrollWidth: 388, down: true });
    // The rows still end where the frame around them does.
    const [row, frame] = await popup.locator(`#${id}`).evaluate((list) => [list.querySelector("li")!.getBoundingClientRect().right, list.parentElement!.getBoundingClientRect().right - 12 - 1]);
    expect(row).toBeCloseTo(frame!, 0);
    for (const control of await popup.locator("button:visible, input:visible:enabled").all()) {
      await control.focus();
      await expect(control).toBeInViewport({ ratio: 1 });
    }
  }
});

test("in high-contrast mode, the focus, the selected tab and the item in use can be told apart", async ({ popup }) => {
  await popup.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin"));
  await expect(themes(popup)).toHaveCount(4);
  for (const name of ["Latte", "Mocha"]) await untilRedrawn(popup, () => theme(popup, `Catppuccin ${name}`).click());
  await untilRedrawn(popup, () => popup.locator("#follow-system").check());
  const style = (selector: string, property: string) => popup.locator(selector).first().evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
  expect(await style("[role=tab][aria-selected=true]", "border-top-color")).not.toBe(await style("[role=tab][aria-selected=false]", "border-top-color"));
  expect(await style("li:has([aria-current=true])", "border-left-width")).toBe("4px");
  expect(await style("li:has([aria-current=false])", "border-left-width")).toBe("0px");
  for (const name of ["light", "dark"]) await expect(popup.getByRole("img", { name: `Used in ${name} mode`, includeHidden: true })).toHaveCSS("color", await style("#themes .name", "color"));
  const systemText = await style("#themes .name", "color");
  expect(new Set(await popup.locator("#icon-packs .octicon").evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).color)))).toEqual(new Set([systemText]));
  for (const selector of ["#themes-tab", "#themes [aria-current=true]", "#follow-system", "#import"]) {
    await popup.locator("#themes-tab").focus();
    await popup.keyboard.press("Tab");
    await popup.locator(selector).focus();
    expect([await style(selector, "outline-style"), await style(selector, "outline-width")], selector).toEqual(["solid", "2px"]);
    expect(await style(selector, "outline-color"), selector).not.toBe(await style("html", "background-color"));
  }
});

for (const [mode, media] of [["light", { colorScheme: "light" }], ["dark", { colorScheme: "dark" }], ["high-contrast", { forcedColors: "active" }]] as const) {
  test(`follows the rules for accessibility in ${mode} mode`, async ({ popup }) => {
    await popup.emulateMedia(media);
    const check = async (view: string) => {
      const { violations, passes } = await new AxeBuilder({ page: popup })
        // Otherwise it opens a page of its own, which a browser with an extension does not allow.
        .setLegacyMode()
        // The samples are in GitHub's colors, and hidden from screen readers.
        .exclude(".sample")
        // In high-contrast mode the system chooses the colors, but the check still finds some of the theme's.
        .disableRules(mode === "high-contrast" ? ["color-contrast"] : [])
        .analyze();
      expect(passes.length).toBeGreaterThan(10);
      expect(violations.map(({ id, nodes }) => `${view}: ${id} ${nodes.map(({ html }) => html).join(" ")}`)).toEqual([]);
    };
    const checkTabs = async (state: string) => {
      for (const [tab] of LISTS) {
        await popup.getByRole("tab", { name: tab }).click();
        await check(`${tab}, ${state}`);
      }
    };
    await checkTabs("empty");
    await fill(popup);
    await popup.reload();
    // The browser forgets the colors of high-contrast mode, although it still says that it is on.
    await popup.emulateMedia({ forcedColors: "none" });
    await popup.emulateMedia(media);
    if (mode === "high-contrast") expect(await popup.locator("#library header").evaluate((header) => getComputedStyle(header).backgroundColor)).toBe("rgb(255, 255, 255)");
    await checkTabs("filled");
    await popup.getByRole("button", { name: "Add font…" }).click();
    await popup.getByRole("checkbox", { name: "Only show fixed-width fonts" }).uncheck();
    await check("Add a code font");
    await popup.getByRole("searchbox").fill("no such font");
    await check("Add a code font, nothing found");
    await popup.getByRole("button", { name: "Back" }).click();
    await popup.locator("#file").setInputFiles({ name: "a.json", mimeType: "application/json", buffer: Buffer.from("{") });
    await popup.locator("#warning").focus();
    await check("a problem");
  });
}
