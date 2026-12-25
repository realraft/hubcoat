import type { Page } from "@playwright/test";
import { POPUP_VARIABLES } from "../../src/popup/colors";
import { expect, test } from "../browser/extension";
import { PAGES } from "./pages";

/** The last one is only used in the preview of GitHub's own colors, for the menu bar. */
const VARIABLES = [...POPUP_VARIABLES, "--bgColor-inset"];

/** The variables as the browser draws them, because GitHub and the popup can write the same color differently. */
const colors = (page: Page) =>
  page.evaluate((names) => {
    const probe = document.body.appendChild(document.createElement("i"));
    const entries = names.map((name) => {
      probe.style.color = `var(${name}, transparent)`;
      return [name, getComputedStyle(probe).color];
    });
    probe.remove();
    return Object.fromEntries(entries) as Record<string, string>;
  }, VARIABLES);

const textFont = (page: Page) =>
  page.evaluate(() => {
    const { fontFamily, fontSize, lineHeight } = getComputedStyle(document.body);
    return { fontFamily, fontSize, lineHeight };
  });

for (const colorScheme of ["light", "dark"] as const) {
  test(`without a theme, the popup has GitHub's ${colorScheme} colors and its text font`, async ({ context, popup }) => {
    const page = await context.newPage();
    for (const each of [page, popup]) await each.emulateMedia({ colorScheme });
    expect((await page.goto(PAGES.repository))?.status()).toBe(200);
    expect(Object.values(await colors(page))).not.toContain("rgba(0, 0, 0, 0)");
    expect.soft(await colors(popup)).toEqual(await colors(page));
    expect.soft(await textFont(popup)).toEqual(await textFont(page));
  });
}
