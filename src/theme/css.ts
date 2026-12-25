import { GITHUB_MODE } from "../content/modes";
import { type FontSettings, isFontName, NO_FONT } from "./font";
import { COLOR_BLIND_THEMES, colorBlindVariables } from "./color-blind";
import { defaultVariables } from "./defaults";
import {
  CODE_SELECTORS,
  DEFAULT_BUTTON_SELECTORS,
  HEADER_SELECTORS,
  GITHUB_CODE_FONTS,
  headerVariables,
  INLINE_CODE_SELECTORS,
  INPUT_SELECTORS,
  pageVariables,
  SIDE_BAR_SELECTORS,
  sideBarVariables,
  syntaxStyles,
} from "./github";
import { linkedVariables } from "./links";
import { buildPalette } from "./palette";
import type { Theme } from "./types";

/** Increase this when the generated CSS changes, so that saved CSS is rebuilt. */
export const CSS_VERSION = 15;

/** Builds the stylesheet for GitHub. It is empty without a theme and a font. */
export function buildCss(theme: Theme | null, font: FontSettings = NO_FONT): string {
  return [...(theme ? themeRules(theme) : []), ...fontRules(font)].join("\n");
}

function fontRules({ family, inline, ligatures }: FontSettings): string[] {
  if (!isFontName(family)) return [];
  const fonts = `"${family}", ${GITHUB_CODE_FONTS}`;
  return [
    rule(inPage(inline ? [...CODE_SELECTORS, ...INLINE_CODE_SELECTORS] : CODE_SELECTORS), {
      // Elements inside these ones set their font again, through this variable.
      "--fontStack-monospace": fonts,
      "font-family": fonts,
      // Signed-in pages are set to "optimizeSpeed", which leaves ligatures out.
      ...(ligatures ? { "text-rendering": "auto" } : { "font-variant-ligatures": "none" }),
    }),
  ];
}

function themeRules(theme: Theme): string[] {
  const palette = buildPalette(theme);
  const syntax = syntaxStyles(theme.tokenRules, palette);

  return [
    // Weaker than GitHub's own rules, so these only count where GitHub has not loaded its values.
    `:where(:root, [data-color-mode]) {\n${declare(defaultVariables(theme.type))}\n}`,
    // Matching every element with a color mode also covers sections that set their own.
    rule([":root", "[data-color-mode]"], {
      "color-scheme": theme.type,
      ...linkedVariables(theme.type),
      ...pageVariables(palette),
      ...syntax.variables,
    }),
    ...COLOR_BLIND_THEMES.map((name) => {
      const chosen = onGitHubTheme(name);
      return rule([chosen, `${chosen} [data-color-mode]`], colorBlindVariables(theme, palette, name));
    }),
    rule(inPage(HEADER_SELECTORS), {
      ...headerVariables(palette),
      "background-color": palette.header,
      color: palette.headerText,
    }),
    rule(inPage(SIDE_BAR_SELECTORS), {
      ...sideBarVariables(palette),
      "background-color": palette.side,
      color: palette.sideText,
    }),
    rule(inPage(INPUT_SELECTORS), {
      "background-color": palette.input,
      // Set through GitHub's variables, so its borders for invalid and focused inputs still show.
      "--borderColor-default": palette.inputBorder,
      "--control-borderColor-rest": palette.inputBorder,
      color: palette.inputText,
    }),
    // The page's text is meant for its background, and can be hard to read on a button. Counters use it.
    rule(inPage(DEFAULT_BUTTON_SELECTORS), {
      "--fgColor-default": "var(--control-fgColor-rest)",
      "--fgColor-muted": "var(--control-fgColor-rest)",
    }),
    ...syntax.fontRules.map(({ selectors, declarations }) => rule(selectors, declarations)),
  ];
}

/** Matches when the theme that GitHub would show has this in its name. */
function onGitHubTheme(name: string): string {
  const [light, dark] = [`[data-light-theme*=${name}]`, `[data-dark-theme*=${name}]`];
  return `:root:is([${GITHUB_MODE}=light]${light}, [${GITHUB_MODE}=dark]${dark}, [${GITHUB_MODE}=auto]:is(${light}, ${dark}))`;
}

/** Makes the selectors more specific than the page-wide rule. */
function inPage(selectors: string[]): string[] {
  return selectors.map((selector) => `:root ${selector}`);
}

/** Everything is !important, so the result does not depend on GitHub's selectors or load order. */
function rule(selectors: string[], declarations: Record<string, string>): string {
  return `${selectors.join(", ")} {\n${declare(declarations, " !important")}\n}`;
}

function declare(declarations: Record<string, string>, priority = ""): string {
  return Object.entries(declarations).map(([name, value]) => `  ${name}: ${value}${priority};`).join("\n");
}
