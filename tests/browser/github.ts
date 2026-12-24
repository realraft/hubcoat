import { readFileSync } from "node:fs";
import type { BrowserContext, Page } from "@playwright/test";
import type { Applied } from "../../src/storage";
import { buildCss, CSS_VERSION } from "../../src/theme/css";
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

export async function fakeGitHub(context: BrowserContext, mode = "light"): Promise<void> {
  await context.route(/^https:\/\/([\w-]+\.)?(github\.com|example\.com)\//, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
        <html data-color-mode="${mode}" data-light-theme="light" data-dark-theme="dark">
        <head><title>GitHub</title><style>${STYLES}</style><script>${FRAME_RECORDER}</script></head>
        <body><main>Code</main>
        <section data-color-mode="dark" data-light-theme="light" data-dark-theme="dark">Dark section</section>
        </body></html>`,
    }),
  );
}

export function fixtureFile(name: "catppuccin" | "dracula") {
  const path = new URL(`../fixtures/${name}.vsix`, import.meta.url);
  return { name: `${name}.vsix`, mimeType: "application/octet-stream", buffer: readFileSync(path) };
}

export async function appliedTheme(name: "catppuccin" | "dracula", label: string): Promise<Applied> {
  const { imported } = await importFile(new File([fixtureFile(name).buffer], `${name}.vsix`));
  const theme = imported.find((entry) => entry.theme.name === label)!.theme;
  return { css: buildCss(theme), type: theme.type, version: CSS_VERSION };
}

export async function setApplied(popup: Page, applied: Applied | null): Promise<void> {
  await popup.evaluate((value) => chrome.storage.local.set({ applied: value }), applied);
}

export function background(page: Page, selector = "body"): Promise<string> {
  return page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);
}

export function rootStyle(page: Page, property: string): Promise<string> {
  return page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name), property);
}
