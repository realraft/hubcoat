import type { Page } from "@playwright/test";
import { expect, test } from "../browser/extension";
import { appliedTheme, background, setApplied } from "../browser/github";
import { PAGES } from "./pages";

const THEMES = [
  ["catppuccin", "Catppuccin Latte"],
  ["dracula", "Dracula Theme"],
] as const;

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

      const { undefinedByGitHub, notCovered, missing } = await compareVariables(page, applied.css);
      const foreign = await findForeignColors(page, applied.css);
      // Only printed, because some are meant to be there, such as issue labels.
      console.log([`\n${label}: ${name}`, "  colors that are not from the theme:", ...foreign.map((line) => `    ${line}`)].join("\n"));

      expect.soft(undefinedByGitHub, "variables that GitHub no longer defines").toEqual([]);
      expect.soft(notCovered, "variables that the theme does not set").toEqual([]);
      expect.soft(missing, "variables that are undefined when GitHub is set to the other mode").toEqual([]);
    });
  }
}

/** Meant to keep their own colors: black, white, avatars, shadows, labels and charts. The theme's terminal colors replace the last ones where they are used. */
const LEFT_TO_GITHUB = /^--(fgColor-(black|white)|bgColor-(black|white)|avatar|shadow|label|display|data|contribution|ansi)/;

/** Compares with all of GitHub's themes, which it lists on every page, including the ones it has not loaded. */
async function compareVariables(page: Page, css: string) {
  const urls = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? link.getAttribute("data-href")));
  const themeSheets = [...new Set(urls)].filter((url): url is string => /\/(light|dark)-\w+\.css$/.test(url ?? ""));
  expect(themeSheets.length).toBeGreaterThan(0);
  const read = async (url: string) => (await page.request.get(url)).text();
  const sheets = await Promise.all(themeSheets.map(read));
  // GitHub keeps a few older variables there, such as the ones for notifications.
  const older = await read(urls.find((url) => /\/global-\w+\.css$/.test(url ?? ""))!);
  const definitions = sheets.flatMap((text) => [...text.matchAll(/(--[\w-]+):([^;}]*)/g)]);
  const defined = new Set(definitions.map((match) => match[1]));
  const covered = new Set([...css.matchAll(/^ {2}(--[\w-]+):/gm)].map((match) => match[1]!));
  // All but hubcoat's own.
  const used = new Set([...css.matchAll(/^ {2}(--(?!hubcoat-)[\w-]+): .* !important;$/gm)].map((match) => match[1]!));
  const fixed = definitions
    // Fully transparent colors suit every theme.
    .filter(([, , value]) => /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value!) && !/^#([\da-f]{3}0|[\da-f]{6}00)$/i.test(value!))
    .map((match) => match[1]!);
  return {
    undefinedByGitHub: [...used].filter((name) => !defined.has(name) && !older.includes(`${name}:`)),
    notCovered: [...new Set(fixed)].filter((name) => !used.has(name) && !LEFT_TO_GITHUB.test(name)),
    missing: [...defined].filter((name) => !covered.has(name!)),
  };
}

/** Lists the visible colors that the generated CSS does not contain, with the elements using them most. */
async function findForeignColors(page: Page, css: string): Promise<string[]> {
  const known = [...new Set([...css.matchAll(/(#[\da-f]{6})(?:[\da-f]{2})? !important/g)].map((match) => match[1]!))];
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
