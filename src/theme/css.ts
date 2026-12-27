import { type FontSettings, isFontName, NO_FONT } from "./font";
import { readableOn } from "./color";
import { COLOR_BLIND_THEMES, colorBlindButtons, colorBlindLogColors, colorBlindSideBar, colorBlindVariables } from "./color-blind";
import { defaultVariables } from "./defaults";
import {
  CHECKS_SELECTOR,
  CODE_SELECTORS,
  DEFAULT_BUTTON_SELECTORS,
  buttonVariables,
  GIST_UNREAD_SELECTOR,
  HEADER_SELECTORS,
  GITHUB_CODE_FONTS,
  GITHUB_MODE,
  headerVariables,
  INLINE_CODE_SELECTORS,
  INPUT_SELECTORS,
  inputVariables,
  LOG_SELECTOR,
  LOG_TEXT_ON_COLOR,
  type LogColor,
  logColors,
  logVariables,
  pageVariables,
  SIDE_BAR_SELECTORS,
  sideBarVariables,
  syntaxStyles,
} from "./github";
import { linkedVariables } from "./links";
import { buildPalette } from "./palette";
import type { Theme } from "./types";

/** Builds the stylesheet for GitHub. It is empty without a theme and a font. */
export function buildCss(theme: Theme | null, font: FontSettings = NO_FONT): string {
  return [...(theme ? themeRules(theme) : []), ...fontRules(font)].join("\n");
}

function fontRules({ family, inline, ligatures }: FontSettings): string[] {
  if (!isFontName(family)) return [];
  const fonts = `"${family}", ${GITHUB_CODE_FONTS}`;
  // Elements inside the selected ones set their font again, through this variable.
  const font = { "--fontStack-monospace": fonts, "font-family": fonts };
  const plain = { "font-variant-ligatures": "none" };
  return [
    // Signed-in pages are set to "optimizeSpeed", which leaves ligatures out.
    rule(inPage(inline ? [...CODE_SELECTORS, ...INLINE_CODE_SELECTORS] : CODE_SELECTORS), { ...font, ...(ligatures ? { "text-rendering": "auto" } : plain) }),
    // Logs always show the characters that were printed.
    rule(inPage([LOG_SELECTOR]), { ...font, ...plain }),
  ];
}

function themeRules(theme: Theme): string[] {
  const palette = buildPalette(theme);
  const syntax = syntaxStyles(theme.tokenRules, palette);
  const usualLogColors = logColors(theme, palette);

  return [
    // Weaker than GitHub's own rules, so these only count where GitHub has not loaded its values.
    `:where(:root, [data-color-mode]) {\n${declare(defaultVariables(theme.type))}\n}`,
    // Matching every element with a color mode also covers sections that set their own.
    rule([":root", "[data-color-mode]"], {
      "color-scheme": theme.type,
      ...linkedVariables(theme.type),
      ...pageVariables(palette),
      ...syntax.variables,
      ...logVariables(usualLogColors, palette),
    }),
    ...logBackgrounds(usualLogColors),
    rule(inPage([LOG_TEXT_ON_COLOR]), { color: "inherit" }),
    ...COLOR_BLIND_THEMES.flatMap((name) => {
      const chosen = onGitHubTheme(name);
      const replaced = colorBlindLogColors(theme, palette, name);
      return [
        rule([chosen, `${chosen} [data-color-mode]`], { ...colorBlindVariables(theme, palette, name), ...logVariables(replaced, palette) }),
        ...logBackgrounds(replaced, chosen),
        rule(SIDE_BAR_SELECTORS.map((selector) => `${chosen} ${selector}`), colorBlindSideBar(theme, palette, name)),
        rule(DEFAULT_BUTTON_SELECTORS.map((selector) => `${chosen} ${selector}`), colorBlindButtons(theme, palette, name)),
      ];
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
    // Disabled ones keep GitHub's look, which has its own variables.
    rule(inPage(INPUT_SELECTORS.map((selector) => `${selector}:not(:disabled, :has(:is(input, textarea, select):disabled))`)), {
      ...inputVariables(palette),
      "background-color": palette.input,
      color: palette.inputText,
    }),
    rule(inPage(DEFAULT_BUTTON_SELECTORS), buttonVariables(palette)),
    rule(inPage([CHECKS_SELECTOR]), Object.fromEntries(["success", "danger", "attention"].map((name) => [`--bgColor-${name}-emphasis`, `var(--fgColor-${name})`]))),
    rule(inPage([GIST_UNREAD_SELECTOR]), { background: "var(--bgColor-accent-emphasis)" }),
    ...syntax.fontRules.map(({ selectors, declarations }) => rule(selectors, declarations)),
  ];
}

/** Programs choose text and background without knowing the theme, so the text is black or white, whichever can be read. */
function logBackgrounds(colors: LogColor[], page = ":root"): string[] {
  return colors.map(({ background, color }) => rule([`${page} ${background}`], { "background-color": color, color: readableOn(color) }));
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
