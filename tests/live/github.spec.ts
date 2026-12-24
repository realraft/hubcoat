import type { Page } from "@playwright/test";
import { expect, test } from "../browser/extension";
import { appliedTheme, background, setApplied } from "../browser/github";

const THEMES = [
  ["catppuccin", "Catppuccin Latte"],
  ["dracula", "Dracula Theme"],
] as const;

const PAGES = {
  repository: "https://github.com/cli/cli",
  file: "https://github.com/cli/cli/blob/trunk/cmd/gen-docs/main.go",
  issues: "https://github.com/cli/cli/issues",
  issue: "https://github.com/cli/cli/issues/326",
  "pull-request": "https://github.com/cli/cli/pull/9000",
  diff: "https://github.com/cli/cli/pull/9000/files",
  commit: "https://github.com/cli/cli/commit/2d910406c690af0ce2ad39f79f948a713321c2b1",
};

for (const [fixture, label] of THEMES) {
  for (const [name, url] of Object.entries(PAGES)) {
    test(`${label}: ${name}`, async ({ context, popup }) => {
      const applied = await appliedTheme(fixture, label);
      await setApplied(popup, applied);
      const page = await context.newPage();
      await page.setViewportSize({ width: 1400, height: 1000 });
      const response = await page.goto(url, { waitUntil: "load" });
      expect(response?.status()).toBe(200);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `live-check/${label.split(" ").at(-1) === "Latte" ? "latte" : "dracula"}-${name}.png` });

      if (name === "pull-request") {
        // The column with the reviewers and labels is part of the page, unlike the file tree in "Files changed".
        expect(await background(page, '[class*="PageLayout-PaneWrapper"]:has(#pr-conversation-sidebar)')).toBe("rgba(0, 0, 0, 0)");
      }

      if (["file", "diff", "commit"].includes(name)) {
        const areaColor = (selector: string) =>
          page.locator(selector).first().evaluate((element) => getComputedStyle(element).getPropertyValue("--bgColor-default"));
        expect(await areaColor("[role=tree]"), "the file tree uses the side bar color").not.toBe(await areaColor("body"));
      }

      const { undefinedByGitHub, notCovered } = await compareVariables(page, applied.css);
      const foreign = await findForeignColors(page, applied.css);
      // Only printed, because some are meant to be there, such as issue labels.
      console.log([`\n${label}: ${name}`, "  colors that are not from the theme:", ...foreign.map((line) => `    ${line}`)].join("\n"));

      expect.soft(undefinedByGitHub, "variables that GitHub no longer defines").toEqual([]);
      expect.soft(notCovered, "variables with a fixed color that the theme does not set").toEqual([]);
    });
  }
}

/** Meant to keep their own colors: black, white, avatars, shadows, labels, charts and terminal output. */
const LEFT_TO_GITHUB = /^--(fgColor-(black|white)|bgColor-(black|white)|avatar|shadow|label|display|data|contribution|(color-)?ansi)/;

/** Compares with all of GitHub's themes, which it lists on every page, including the ones it has not loaded. */
async function compareVariables(page: Page, css: string) {
  const urls = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? link.getAttribute("data-href")));
  const themeSheets = [...new Set(urls)].filter((url): url is string => /\/(light|dark)-\w+\.css$/.test(url ?? ""));
  expect(themeSheets.length).toBeGreaterThan(0);
  const sheets = await Promise.all(themeSheets.map(async (url) => (await page.request.get(url)).text()));
  const definitions = sheets.flatMap((text) => [...text.matchAll(/(--[\w-]+):([^;}]*)/g)]);
  const defined = new Set(definitions.map((match) => match[1]));
  const used = new Set([...css.matchAll(/^ {2}(--[\w-]+):/gm)].map((match) => match[1]!));
  const fixed = definitions
    // Fully transparent colors suit every theme.
    .filter(([, , value]) => /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value!) && !/^#([\da-f]{3}0|[\da-f]{6}00)$/i.test(value!))
    .map((match) => match[1]!);
  return {
    undefinedByGitHub: [...used].filter((name) => !defined.has(name)),
    notCovered: [...new Set(fixed)].filter((name) => !used.has(name) && !LEFT_TO_GITHUB.test(name)),
  };
}

/** Lists the visible colors that the generated CSS does not contain, with the elements using them most. */
async function findForeignColors(page: Page, css: string): Promise<string[]> {
  const known = [...new Set([...css.matchAll(/#[\da-f]{6}\b/g)].map((match) => match[0]))];
  return page.evaluate((themeColors) => {
    const themed = new Set(themeColors.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(",")));
    const found = new Map<string, { area: number; count: number; where: string }>();
    for (const element of document.querySelectorAll("body, body *")) {
      const box = element.getBoundingClientRect();
      if (box.width < 2 || box.height < 2 || box.top > innerHeight || !element.checkVisibility({ opacityProperty: true })) continue;
      const style = getComputedStyle(element);
      const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      const colors = { background: style.backgroundColor, ...(hasText && { text: style.color }), ...(parseFloat(style.borderBottomWidth) > 0 && { border: style.borderBottomColor }) };
      for (const [kind, color] of Object.entries(colors)) {
        const [red, green, blue, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
        if (alpha === 0 || themed.has([red, green, blue].join(","))) continue;
        const key = `${kind} ${color}`;
        const entry = found.get(key) ?? { area: 0, count: 0, where: "" };
        const area = box.width * box.height;
        if (area > entry.area) entry.where = `${element.tagName.toLowerCase()}.${[...element.classList].slice(0, 3).join(".")}`;
        found.set(key, { area: Math.max(area, entry.area), count: entry.count + 1, where: entry.where });
      }
    }
    return [...found].sort((a, b) => b[1].area - a[1].area).slice(0, 12)
      .map(([key, { count, where }]) => `${key} on ${count} element(s), largest: ${where}`);
  }, known);
}
