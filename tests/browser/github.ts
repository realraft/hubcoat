import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type BrowserContext, expect, type Locator, type Page } from "@playwright/test";
import { build } from "esbuild";
import type { Applied, SavedApplied } from "../../src/storage";
import { buildCss } from "../../src/theme/css";
import type { FontSettings } from "../../src/theme/font";
import { importFile } from "../../src/theme/import";

export const GITHUB_LIGHT = "rgb(255, 255, 255)";
export const GITHUB_DARK = "rgb(13, 17, 23)";
export const LATTE_PAGE = "rgb(239, 241, 245)";
export const DRACULA_PAGE = "rgb(40, 42, 54)";

/** The same kinds of selectors that GitHub uses for its own themes. */
const STYLES = `
  [data-color-mode=light][data-light-theme=light], [data-color-mode=auto][data-light-theme=light] {
    --bgColor-default: #fff; --fgColor-default: #1f2328; --unmapped: light; }
  [data-color-mode=dark][data-dark-theme=dark], [data-color-mode=auto][data-light-theme=dark] {
    --bgColor-default: #0d1117; --fgColor-default: #f0f6fc; --unmapped: dark; }
  [data-color-mode=light], [data-color-mode=auto] { color-scheme: light; }
  [data-color-mode=dark] { color-scheme: dark; }
  body, section { background-color: var(--bgColor-default); color: var(--fgColor-default); }`;

/** Notes, for every frame, whether the page is visible and which background it has. */
const FRAME_RECORDER = `
  window.frames_ = [];
  (function record() {
    const style = getComputedStyle(document.documentElement);
    frames_.push({ visible: style.visibility === "visible", page: style.getPropertyValue("--bgColor-default") });
    if (frames_.length < 60) requestAnimationFrame(record);
  })();`;

export function fakePage(mode = "light", { head = "", bodyClass = "", body = "<main>Code</main>" } = {}): string {
  return `<!doctype html>
    <html data-color-mode="${mode}" data-light-theme="light" data-dark-theme="dark">
    <head><title>GitHub</title><style>${STYLES}</style><script>${FRAME_RECORDER}</script>${head}</head>
    <body class="${bodyClass}">${body}
    <section data-color-mode="dark" data-light-theme="light" data-dark-theme="dark">Dark section</section>
    </body></html>`;
}

export async function fakeGitHub(context: BrowserContext, ...page: Parameters<typeof fakePage>): Promise<void> {
  await context.route(/^https:\/\/([\w-]+\.)?(github\.com|example\.com)\//, (route) =>
    route.fulfill({ contentType: "text/html", body: fakePage(...page) }));
}

/** Makes a script for a page out of code that imports from the extension's source. */
export async function bundle(contents: string): Promise<string> {
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: fileURLToPath(new URL("../..", import.meta.url)) },
    bundle: true,
    write: false,
    format: "iife",
  });
  return outputFiles[0]!.text;
}

export function fixtureFile(name: "catppuccin" | "dracula" | "catppuccin-icons" | "material-icons") {
  const path = new URL(`../fixtures/${name}.vsix`, import.meta.url);
  return { name: `${name}.vsix`, mimeType: "application/octet-stream", buffer: readFileSync(path) };
}

export async function appliedTheme(name: "catppuccin" | "dracula", label: string): Promise<Applied> {
  const { imported } = await importFile(new File([fixtureFile(name).buffer], `${name}.vsix`));
  const theme = imported.find((entry) => entry.theme.name === label)!.theme;
  return { css: buildCss(theme), type: theme.type };
}

/** The buttons that choose an imported theme, or GitHub's own colors. */
export const themes = (popup: Page) => popup.locator("#themes .use:not(#github-colors)");
export const theme = (popup: Page, name: string) => themes(popup).and(popup.getByRole("button", { name }));
export const githubColors = (popup: Page) => popup.locator("#github-colors");

export const tab = (popup: Page, name: string) => popup.getByRole("tab", { name });
/** What did not work, beside the title. */
export const status = (popup: Page) => popup.locator("#status");

/** Exactly one item in a list is in use, and it is this one. */
export async function expectInUse(item: Locator): Promise<void> {
  await expect(item).toHaveAttribute("aria-current", "true");
  await expect(item.page().locator("ul:visible [aria-current=true]")).toHaveCount(1);
}

/** Does something that is saved, and waits until the lists are drawn again. A click or key press at that moment would be lost. */
export async function untilRedrawn(popup: Page, action: () => Promise<void>): Promise<void> {
  await githubColors(popup).evaluate((row) => row.setAttribute("data-old", ""));
  await action();
  await expect(popup.locator("[data-old]")).toHaveCount(0);
}

export const HACK = "Hack Nerd Font Mono";
/** Has ligatures, unlike Hack. */
export const CASCADIA = "Cascadia Code";

export const FONT_FILES: Record<string, string> = { [HACK]: "HackNerdFontMono-Regular.ttf", [CASCADIA]: "CascadiaCode.ttf" };

export function appliedFont(font: Partial<FontSettings> = {}, theme: Applied | null = null): Applied {
  const css = buildCss(null, { family: HACK, inline: false, ligatures: false, ...font });
  return { css: theme ? `${theme.css}\n${css}` : css, type: theme?.type ?? null };
}

/** Lets the browser say that these are the fonts on the computer. Only the ones that can be drawn are offered. */
export async function listFonts(popup: Page, names: string[]): Promise<void> {
  await popup.evaluate((names) => {
    chrome.fontSettings.getFontList = async () => names.map((fontId) => ({ fontId, displayName: fontId }));
  }, names);
}

/** Makes a font usable on a page as if it were installed, without installing it on the computer. */
export async function provideFont(page: Page, name = HACK, names = [name]): Promise<void> {
  const data = readFileSync(new URL(`../fixtures/${FONT_FILES[name]}`, import.meta.url)).toString("base64");
  await page.evaluate(async ({ names, data }) => {
    const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
    const fonts = await Promise.all(names.map((name) => new FontFace(name, bytes).load()));
    for (const font of fonts) document.fonts.add(font);
  }, { names, data });
}

/** The first font that the CSS gives each of the elements. */
export function firstFonts(elements: Locator): Promise<string[]> {
  return elements.evaluateAll((all) => all.map((element) => getComputedStyle(element).fontFamily.split(",")[0]!.replaceAll('"', "")));
}

/** The font that the browser really draws an element's own text with, whatever the CSS says. */
export async function drawnFont(page: Page, selector: string): Promise<string> {
  // The browser answers from the last frame it drew, which can be older than the latest styles.
  await page.evaluate(() => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))));
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
  await session.detach();
  return fonts.map((font) => font.familyName).join(", ");
}

export async function setApplied(popup: Page, applied: SavedApplied): Promise<void> {
  await popup.evaluate((value) => chrome.storage.local.set({ applied: value }), applied);
}

export function background(page: Page, selector = "body"): Promise<string> {
  return page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);
}

export function rootStyle(page: Page, property: string): Promise<string> {
  return page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name), property);
}
