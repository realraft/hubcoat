import type { Page } from "@playwright/test";
import { expect, test } from "../browser/extension";
import { appliedFont, drawnFont, firstFonts, HACK, provideFont, setApplied } from "../browser/github";
import { PAGES } from "./pages";

const CHECKS = {
  // "code" is drawn in the font. "other" is not, whatever the settings.
  file: { code: ".react-file-line span", rows: ".react-file-line", other: ".text-mono" },
  diff: { code: ".blob-code-inner", rows: ".blob-code", other: ".commit-ref, .file-info, .file-info a" },
  commit: { code: "code.diff-text", rows: ".diff-text-cell", other: ".text-mono, .prc-BranchName-BranchName-CMTaU, h3 code" },
  issue: { code: ".markdown-body pre", rows: ".markdown-body pre", other: ".commit-link tt, [class*=commitHashLink]" },
  gist: { code: ".blob-code-inner", rows: ".blob-code", other: ".gist-blob-name" },
};

const fonts = async (page: Page, selector: string) => [...new Set(await firstFonts(page.locator(selector)))];
const heights = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));

for (const [name, { code, rows, other }] of Object.entries(CHECKS)) {
  test(`code font: ${name}`, async ({ context, popup }) => {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1400, height: 1000 });
    const response = await page.goto(PAGES[name as keyof typeof CHECKS], { waitUntil: "load" });
    expect(response?.status()).toBe(200);
    await page.waitForTimeout(2500);
    await provideFont(page);
    const before = { others: await fonts(page, other), heights: await heights(page, rows) };
    expect(before.heights.length).toBeGreaterThan(0);

    for (const ligatures of [false, true]) {
      await setApplied(popup, appliedFont({ inline: true, ligatures }));
      await expect.poll(() => fonts(page, code)).toEqual([HACK]);
      expect(await fonts(page, other)).toEqual(before.others);
      if (name !== "issue") expect(await heights(page, rows), "code keeps its line height").toEqual(before.heights);
      if (name === "file") expect(await selectionOffset(page), "the selection lines up with the code").toBeLessThan(0.5);
    }
    if (name === "issue") expect(await fonts(page, ".markdown-body p code")).toEqual([HACK]);
    const drawn = { file: ".react-file-line", diff: ".blob-code-inner.blob-code-marker", commit: "", issue: ".markdown-body pre code", gist: ".blob-code-inner" }[name];
    if (drawn) expect(await drawnFont(page, drawn)).toContain(HACK);
    await page.screenshot({ path: `live-check/font-${name}.png` });
  });
}

/** How far the invisible text that GitHub lets users select ends from the visible text, in pixels, on the worst line. */
function selectionOffset(page: Page): Promise<number> {
  return page.evaluate(() => {
    const layer = getComputedStyle(document.querySelector("textarea.react-blob-print-hide")!);
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = `${layer.fontWeight} ${layer.fontSize} ${layer.fontFamily}`;
    // The canvas gives tabs, and the line breaks in empty lines, a width that they do not have on the page.
    const lines = [...document.querySelectorAll(".react-file-line")].filter(({ textContent }) => textContent?.trim() && !textContent.includes("\t"));
    if (lines.length < 10) throw new Error("Too few lines to compare");
    return Math.max(...lines.map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return Math.abs(range.getBoundingClientRect().width - context.measureText(line.textContent!).width);
    }));
  });
}
