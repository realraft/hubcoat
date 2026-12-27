import type { Page } from "@playwright/test";
import type { Applied } from "../../src/storage";
import { contrast } from "../../src/theme/color";
import { expect, test } from "./extension";
import {
  appliedFont, appliedTheme, background, bundle, DRACULA_PAGE, fakeGitHub, firstFonts, GITHUB_DARK, GITHUB_LIGHT, HACK, LATTE_PAGE, rootStyle, setApplied,
} from "./github";

const latte = await appliedTheme("catppuccin", "Catppuccin Latte");
const dracula = await appliedTheme("dracula", "Dracula Theme");
const URL_ = "https://github.com/owner/repo";

type Frame = { visible: boolean; page: string };
const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { frames_: Frame[] }).frames_);

test("shows the theme from the first visible frame", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, dracula);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  await expect.poll(async () => (await frames(page)).length).toBeGreaterThan(10);
  const visible = (await frames(page)).filter((frame) => frame.visible);
  expect(visible.length).toBeGreaterThan(0);
  expect(visible.every((frame) => frame.page === "#282a36")).toBe(true);
});

test.describe("switching with the system", () => {
  const both = (light: Applied | null, dark: Applied | null) => ({ light, dark });

  for (const [system, color, name] of [["light", LATTE_PAGE, "#eff1f5"], ["dark", DRACULA_PAGE, "#282a36"]] as const) {
    test(`a ${system} system has its theme from the first visible frame`, async ({ context, popup }) => {
      await fakeGitHub(context, system === "light" ? "dark" : "light");
      await setApplied(popup, both(latte, dracula));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: system });
      await page.goto(URL_);
      await expect.poll(() => background(page)).toBe(color);
      await expect.poll(async () => (await frames(page)).length).toBeGreaterThan(10);
      const visible = (await frames(page)).filter((frame) => frame.visible);
      expect(visible.length).toBeGreaterThan(0);
      expect(new Set(visible.map((frame) => frame.page))).toEqual(new Set([name]));
    });
  }

  for (const mode of ["light", "dark", "auto"] as const) {
    test(`an open page changes with the system, whatever GitHub is set to: ${mode}`, async ({ context, popup }) => {
      await fakeGitHub(context, mode);
      await setApplied(popup, both(latte, dracula));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto(URL_);
      const attribute = (name: string) => page.locator("html").getAttribute(name);
      for (const [system, color] of [["light", LATTE_PAGE], ["dark", DRACULA_PAGE], ["light", LATTE_PAGE]] as const) {
        await page.emulateMedia({ colorScheme: system });
        await expect.poll(() => background(page)).toBe(color);
        expect(await attribute("data-color-mode")).toBe(system);
        // Still known for the way back, and for GitHub's themes for color blindness.
        expect(await attribute("data-hubcoat-github-mode")).toBe(mode);
      }
      await setApplied(popup, null);
      await expect.poll(() => attribute("data-color-mode")).toBe(mode);
    });
  }

  test("a mode without a theme has GitHub's own colors, and one theme for both stays as it is", async ({ context, popup }) => {
    await fakeGitHub(context, "light");
    await setApplied(popup, both(null, dracula));
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(URL_);
    await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
    expect(await page.locator("html").getAttribute("data-color-mode")).toBe("light");
    expect(await page.locator("html").getAttribute("data-hubcoat-github-mode")).toBeNull();
    // The popup saves one theme again when the setting is turned off.
    await setApplied(popup, dracula);
    await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.emulateMedia({ colorScheme: "light" });
    expect(await background(page)).toBe(DRACULA_PAGE);
  });
});

test("shows GitHub's own colors when no theme is active", async ({ context }) => {
  await fakeGitHub(context);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => rootStyle(page, "visibility")).toBe("visible");
  expect(await background(page)).toBe(GITHUB_LIGHT);
});

test("a light theme covers a dark page and sections with their own mode, and can be undone", async ({ context, popup }) => {
  await fakeGitHub(context, "dark");
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  expect(await background(page, "section")).toBe(LATTE_PAGE);
  expect(await rootStyle(page, "color-scheme")).toBe("light");
  expect(await rootStyle(page, "--unmapped")).toBe("light");

  await setApplied(popup, null);
  await expect.poll(() => background(page)).toBe(GITHUB_DARK);
  expect(await rootStyle(page, "color-scheme")).toBe("dark");
  expect(await page.locator("html").getAttribute("data-color-mode")).toBe("dark");
  expect(await page.locator("html > style").count()).toBe(0);
});

test("keeps the theme when GitHub changes its mode, and restores the new mode", async ({ context, popup }) => {
  await fakeGitHub(context, "dark");
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  const mode = () => page.locator("html").getAttribute("data-color-mode");

  await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "auto"));
  await expect.poll(mode).toBe("light");
  await setApplied(popup, null);
  await expect.poll(mode).toBe("auto");

  // The mode GitHub chooses can also be the one the theme already uses.
  await setApplied(popup, latte);
  await expect.poll(mode).toBe("light");
  await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "light"));
  await setApplied(popup, null);
  await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
  expect(await mode()).toBe("light");
});

test("stays applied when GitHub replaces the page's contents", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, dracula);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);

  await page.evaluate(() => {
    const styles = document.head.querySelector("style")!.cloneNode(true);
    const head = document.createElement("head");
    head.append(styles);
    document.head.replaceWith(head);
    const body = document.createElement("body");
    body.textContent = "Pull requests";
    document.body.replaceWith(body);
    history.pushState({}, "", "/owner/repo/pulls");
  });
  await expect(page.locator("body")).toHaveText("Pull requests");
  expect(await background(page)).toBe(DRACULA_PAGE);

  await page.evaluate(() => document.querySelectorAll("html > style").forEach((style) => style.remove()));
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
});

test("side columns use the side bar color, and the page around them does not", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  // The same elements and classes as on GitHub's signed-in pages.
  await page.evaluate(() => {
    document.body.innerHTML = `
      <style>
        .color-bg-default { background-color: var(--bgColor-default) !important; }
        .feed-background { background-color: var(--bgColor-inset); }
      </style>
      <div class="d-md-flex feed-background"><aside class="feed-left-sidebar color-bg-default">Repositories</aside></div>
      <div id="diff-comparison-viewer-container"><div class="prc-PageLayout-PaneWrapper-pHPop Pane__6eabVg" data-position="start">Files</div></div>
      <div id="diff-comparison-viewer-container" class="conversation"><div class="prc-PageLayout-PaneWrapper-pHPop pane__noa343" data-position="end">Reviewers</div></div>
      <div id="commit" class="prc-PageLayout-PaneWrapper-pHPop" data-position="start"><div id="diff_file_tree">Files</div></div>
      <div id="repos-file-tree-sidebar">Files</div>
      <div id="other"><div class="prc-PageLayout-PaneWrapper-pHPop">Not a file tree</div></div>`;
  });
  const SIDE = "rgb(230, 233, 239)";
  await expect.poll(() => background(page, ".feed-left-sidebar")).toBe(SIDE);
  expect(await background(page, "#diff-comparison-viewer-container > [data-position=start]")).toBe(SIDE);
  expect(await background(page, ".conversation > div")).toBe("rgba(0, 0, 0, 0)");
  expect(await background(page, "#commit")).toBe(SIDE);
  expect(await background(page, "#repos-file-tree-sidebar")).toBe(SIDE);
  expect(await background(page, ".feed-background")).toBe(LATTE_PAGE);
  expect(await background(page, "#other > div")).toBe("rgba(0, 0, 0, 0)");
});

test("text inputs use the input color, and keep GitHub's border for invalid ones", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  // The classes GitHub uses for its search fields, issue comment box and pull request comment box.
  await page.evaluate(() => {
    document.body.innerHTML = `
      <style>
        [class*="TextInputBaseWrapper"], .FormControl-textarea {
          background-color: var(--bgColor-default); border: 1px solid var(--control-borderColor-rest); }
        [class*="TextInputBaseWrapper"][data-validation=error] { border-color: rgb(1, 2, 3); }
      </style>
      <span id="field" class="prc-components-TextInputWrapper-Hpdqi prc-components-TextInputBaseWrapper-wY-n0"><input></span>
      <span id="issue" class="prc-components-TextInputBaseWrapper-wY-n0"><textarea class="prc-Textarea-TextArea-snlco"></textarea></span>
      <span id="invalid" class="prc-components-TextInputBaseWrapper-wY-n0" data-validation="error"><textarea></textarea></span>
      <textarea id="pull" class="FormControl-textarea"></textarea>
      <span id="disabled" class="prc-components-TextInputBaseWrapper-wY-n0"><input disabled></span>
      <textarea id="off" class="FormControl-textarea" disabled></textarea>`;
  });
  const INPUT = "rgb(204, 208, 218)";
  await expect.poll(() => background(page, "#field")).toBe(INPUT);
  expect(await background(page, "#issue")).toBe(INPUT);
  expect(await background(page, "#pull")).toBe(INPUT);
  // GitHub's own rules for disabled fields apply.
  for (const id of ["#disabled", "#off"]) expect(await background(page, id)).toBe(LATTE_PAGE);
  const border = (selector: string) => page.locator(selector).evaluate((element) => getComputedStyle(element).borderTopColor);
  expect(await border("#issue")).toBe(await border("#field"));
  expect(await border("#invalid")).toBe("rgb(1, 2, 3)");
});

test("a search field keeps the colors of its filters", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  // GitHub lays the transparent text of the input over a copy with colors.
  await page.evaluate(() => {
    document.body.innerHTML = `
      <style>.QueryBuilder-Input { color: transparent; background: transparent }</style>
      <div class="QueryBuilder-StyledInput"><div><span>is:</span><span style="color: var(--fgColor-accent)">open</span></div>
        <input class="FormControl-input QueryBuilder-Input" value="is:open"></div>
      <input id="usual" class="FormControl-input">`;
  });
  const INPUT = "rgb(204, 208, 218)";
  await expect.poll(() => background(page, ".QueryBuilder-StyledInput")).toBe(INPUT);
  expect(await background(page, "#usual")).toBe(INPUT);
  expect(await background(page, ".QueryBuilder-Input")).toBe("rgba(0, 0, 0, 0)");
  expect(await page.locator(".QueryBuilder-Input").evaluate((input) => getComputedStyle(input).color)).toBe("rgba(0, 0, 0, 0)");
});

test("counters and muted text on a button are as readable as the button's other text", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  await page.evaluate(() => {
    document.body.innerHTML = `
      <style>.color-fg-muted { color: var(--fgColor-muted); } b { color: var(--fgColor-default); } button { color: var(--button-default-fgColor-rest); }</style>
      <button id="new" class="prc-Button-ButtonBase-9n-Xk" data-variant="default"><span class="color-fg-muted">Period:</span><b>85k</b></button>
      <button id="old" class="Button--secondary Button"><span class="color-fg-muted">Sort by:</span></button>
      <button id="plain" class="Button--invisible Button">Oldest</button>
      <div class="AppHeader"><button id="header" class="Button--secondary Button"><span class="color-fg-muted">New</span></button></div>
      <p class="color-fg-muted">Opened yesterday</p>`;
  });
  const color = (selector: string) => page.locator(selector).evaluate((element) => getComputedStyle(element).color);
  // Latte's text is hard to read on its color for buttons, so it is a bit darker there.
  const TEXT = "rgb(76, 79, 105)", ON_BUTTONS = "rgb(61, 63, 84)";
  await expect.poll(() => color("#new span")).toBe(ON_BUTTONS);
  for (const selector of ["#new", "#new b", "#old", "#old span"]) expect(await color(selector)).toBe(ON_BUTTONS);
  // Without a background, or in the menu bar's color.
  for (const selector of ["#plain", "#header", "#header span"]) expect(await color(selector)).toBe(TEXT);
  expect(await color("p")).toBe("rgb(101, 103, 126)");
});

test("a light theme colors the buttons of a dark GitHub, which does not load its light variables", async ({ context, popup }) => {
  // GitHub's buttons fall back to its own light colors when the variable is not defined.
  await fakeGitHub(context, "dark", { head: "<style>button { background: var(--button-default-bgColor-rest, #f6f8fa); }</style>" });
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  await page.evaluate(() => { document.body.innerHTML = "<button>Fork</button>"; });
  await expect.poll(() => background(page, "button")).toBe("rgb(172, 176, 190)");
});

test("follows GitHub's themes for color blindness, in the mode that GitHub would use", async ({ context, popup }) => {
  await fakeGitHub(context, "dark");
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  // The file tree has colors of its own.
  await page.evaluate(() => document.body.append(document.createElement("file-tree")));
  const green = () => page.evaluate(() => [document.documentElement, document.querySelector("section")!, document.querySelector("file-tree")!].map((element) => getComputedStyle(element).getPropertyValue("--fgColor-success")));
  const set = (attribute: string, value: string) => page.evaluate(([name, value]) => document.documentElement.setAttribute(name!, value!), [attribute, value]);
  const [usual, blue] = [["#307820", "#307820", "#307820"], ["#1b5cdc", "#1b5cdc", "#1b5cdc"]];
  await expect.poll(green).toEqual(usual);
  await set("data-dark-theme", "dark_colorblind_high_contrast");
  expect(await green()).toEqual(blue);
  await set("data-dark-theme", "dark_tritanopia");
  expect(await green()).toEqual(blue);
  // Now GitHub would show its usual light theme.
  await set("data-color-mode", "light");
  await expect.poll(green).toEqual(usual);
  await set("data-light-theme", "light_colorblind");
  expect(await green()).toEqual(blue);

  await setApplied(popup, null);
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttributeNames().sort())).toEqual(["data-color-mode", "data-dark-theme", "data-light-theme"]);
});

for (const [mode, name] of [["light", "GitHub's own value"], ["dark", "a copy of it when GitHub has not loaded it"]] as const) {
  test(`a color that the theme leaves alone is ${name}`, async ({ context, popup }) => {
    // Someone who has chosen another theme on GitHub, for example because of color blindness.
    const head = "<style>[data-color-mode=light][data-light-theme=custom] { --contribution-winter-bgColor-1: #0000ff; }</style>";
    await fakeGitHub(context, mode, { head });
    await setApplied(popup, latte);
    const page = await context.newPage();
    await page.goto(URL_);
    if (mode === "light") await page.evaluate(() => document.documentElement.setAttribute("data-light-theme", "custom"));
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--contribution-winter-bgColor-1")))
      .toBe(mode === "light" ? "#0000ff" : "#b6e3ff");
  });
}

test("logs use the theme's terminal colors, with readable text on colored backgrounds", async ({ context, popup }) => {
  const names = ["b", "r", "g", "y", "bl", "m", "c", "w", "gr", "b-br", "r-br", "g-br", "y-br", "bl-br", "m-br", "c-br", "w-br"];
  const variables = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white", "gray", "black-bright", "red-bright", "green-bright", "yellow-bright", "blue-bright", "magenta-bright", "cyan-bright", "white-bright"];
  // GitHub's own rules.
  const styles = names.map((name, index) => `.ansifg-${name} { color: var(--color-ansi-${variables[index]}) } .ansibg-${name} { background-color: var(--color-ansi-${variables[index]}) }`).join("\n");
  await fakeGitHub(context, "dark", {
    head: `<style>${styles}</style>`,
    body: `<main>${names.map((name) => `<i class="ansifg-${name}">a</i><b class="ansibg-${name}">a</b>`).join("")}
      <p class="ansifg-w ansibg-r">ERROR</p><p class="ansibg-g"><u class="ansifg-w">PASS</u></p></main>`,
  });
  await setApplied(popup, await appliedTheme("catppuccin", "Catppuccin Mocha"));
  const page = await context.newPage();
  await page.goto("https://github.com/owner/repo/actions/runs/1/job/2");
  const colors = (selector: string) => page.locator(selector).evaluateAll((all) => all.map((element) => [getComputedStyle(element).color, getComputedStyle(element).backgroundColor]));
  const [red, green, black] = ["rgb(243, 139, 168)", "rgb(166, 227, 161)", "rgb(0, 0, 0)"];

  expect(await colors(".ansifg-r:not(p), .ansifg-g")).toEqual([[red, "rgba(0, 0, 0, 0)"], [green, "rgba(0, 0, 0, 0)"]]);
  expect(await colors("p, u")).toEqual([[black, red], [black, green], [black, "rgba(0, 0, 0, 0)"]]);
  const hex = (color: string) => `#${color.match(/\d+/g)!.map((value) => Number(value).toString(16).padStart(2, "0")).join("")}`;
  const expectReadable = (text: string, back: string) => expect(contrast(hex(text), hex(back)), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5);
  const [text, backgrounds] = [await colors("i"), await colors("b")];
  expect([text.length, backgrounds.length]).toEqual([17, 17]);
  expect(new Set(backgrounds.map(([, back]) => back)).size).toBeGreaterThan(10);
  for (const [color] of text) expectReadable(color!, await background(page));
  for (const [color, back] of backgrounds) expectReadable(color!, back!);

  // As in GitHub's theme for red-green color blindness, green is blue and red is orange. The other colors stay.
  await page.evaluate(() => document.documentElement.setAttribute("data-dark-theme", "dark_colorblind"));
  expect(await colors(".ansifg-g")).toEqual([["rgb(116, 168, 252)", "rgba(0, 0, 0, 0)"]]);
  expect(await colors("b.ansibg-r, b.ansibg-g")).toEqual([[black, "rgb(250, 179, 135)"], [black, "rgb(116, 168, 252)"]]);
  expect(await colors("i:not(.ansifg-g, .ansifg-r, .ansifg-g-br, .ansifg-r-br)")).toEqual(text.filter((_, index) => !/^[rg](-br)?$/.test(names[index]!)));

  await page.evaluate(() => document.documentElement.setAttribute("data-dark-theme", "dark"));
  await setApplied(popup, null);
  await expect.poll(() => background(page)).toBe(GITHUB_DARK);
  expect(await colors("b.ansibg-r")).toEqual([[expect.any(String), "rgba(0, 0, 0, 0)"]]);
});

test("updates every open tab without a reload", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, latte);
  const tabs = [await context.newPage(), await context.newPage()];
  for (const tab of tabs) {
    await tab.goto(URL_);
    await tab.evaluate(() => Object.assign(window, { notReloaded: true }));
  }
  for (const [applied, expected] of [[dracula, DRACULA_PAGE], [null, GITHUB_LIGHT], [latte, LATTE_PAGE]] as const) {
    await setApplied(popup, applied);
    for (const tab of tabs) await expect.poll(() => background(tab)).toBe(expected);
  }
  for (const tab of tabs) expect(await tab.evaluate(() => "notReloaded" in window)).toBe(true);
});

test("works on Gist too, with the code font, and changes in open tabs", async ({ context, popup }) => {
  await fakeGitHub(context, "light", { body: '<main><table><tr><td class="blob-code">code</td></tr></table></main>' });
  await setApplied(popup, appliedFont({}, dracula));
  const pages: Page[] = [];
  // One after the other, because a busy computer can take longer than the page stays hidden.
  for (const url of ["https://github.com/owner/repo", "https://gist.github.com/owner/1", "https://gist.github.com/owner/1/revisions"]) {
    const page = await context.newPage();
    pages.push(page);
    await page.goto(url);
    await expect.poll(async () => (await frames(page)).filter(({ visible }) => visible).length).toBeGreaterThan(5);
    expect(new Set((await frames(page)).filter(({ visible }) => visible).map((frame) => frame.page))).toEqual(new Set(["#282a36"]));
    expect(await firstFonts(page.locator(".blob-code"))).toEqual([HACK]);
  }
  await setApplied(popup, latte);
  for (const page of pages) await expect.poll(() => background(page)).toBe(LATTE_PAGE);
});

test("does nothing outside GitHub and Gist", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, dracula);
  for (const url of ["https://example.com/", "https://docs.github.com/"]) {
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForTimeout(300);
    expect(await background(page)).toBe(GITHUB_LIGHT);
    expect(await page.locator("html > style").count()).toBe(0);
  }
});

test.describe("when the theme cannot be read normally", () => {
  /** Runs the page script with a stand-in for extension storage. */
  const pageScript = (read: string, onChange = "() => {}") => bundle(`
    import { hideUntil } from "./src/content/cover";
    import { startTheming } from "./src/content/theming";
    const root = () => document.documentElement;
    const start = () => hideUntil(root(), startTheming(root(), { read: () => ${read}, onChange: ${onChange} }).ready);
    // Unlike a real content script, this one can run before the root element exists.
    if (document.documentElement) start();
    else new MutationObserver((_, observer) => { observer.disconnect(); start(); }).observe(document, { childList: true });`);

  test("a failed read still shows the page", async ({ context }) => {
    await fakeGitHub(context);
    const page = await context.newPage();
    const reported = page.waitForEvent("console", (message) => message.text().includes("could not read"));
    await page.addInitScript(await pageScript(`Promise.reject(new Error("unavailable"))`));
    await page.goto(URL_);
    await reported;
    await expect.poll(() => rootStyle(page, "visibility")).toBe("visible");
    expect(await background(page)).toBe(GITHUB_LIGHT);
  });

  test("a slow read shows the page first and the theme when it arrives", async ({ context }) => {
    await fakeGitHub(context);
    const page = await context.newPage();
    const slow = `new Promise((resolve) => setTimeout(resolve, 2500, ${JSON.stringify(dracula)}))`;
    await page.addInitScript(await pageScript(slow));
    await page.goto(URL_);
    await expect.poll(() => rootStyle(page, "visibility"), { timeout: 2000 }).toBe("visible");
    expect(await background(page)).toBe(GITHUB_LIGHT);
    expect((await frames(page))[0]!.visible).toBe(false);
    await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  });

  test("a theme chosen during a slow read is not replaced by the one that was read", async ({ context }) => {
    await fakeGitHub(context);
    const page = await context.newPage();
    await page.addInitScript(await pageScript(
      "new Promise((resolve) => { window.finishRead = resolve; })",
      "(listener) => { window.change = listener; }",
    ));
    await page.goto(URL_);
    const call = (name: string, applied: Applied) =>
      page.evaluate(([name, applied]) => (window as unknown as Record<string, (applied: unknown) => void>)[name]!(applied), [name, applied] as const);
    await call("change", dracula);
    expect(await background(page)).toBe(DRACULA_PAGE);
    await call("finishRead", latte);
    expect(await background(page)).toBe(DRACULA_PAGE);
  });
});
