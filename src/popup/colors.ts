import { contrast, flatten, MIN_TEXT_CONTRAST, mix, readable, readableOn } from "../theme/color";
import { pageVariables, syntaxStyles, type Variables } from "../theme/github";
import { buildPalette } from "../theme/palette";
import type { Theme, ThemeType } from "../theme/types";

/** The variables of GitHub's that the popup is drawn with. popup.css has GitHub's own values for them, and for the menu bar. */
export const POPUP_VARIABLES = [
  "--bgColor-default",
  "--bgColor-neutral-muted",
  "--bgColor-accent-muted",
  "--bgColor-danger-muted",
  "--fgColor-default",
  "--fgColor-muted",
  "--fgColor-accent",
  "--fgColor-success",
  "--fgColor-attention",
  "--fgColor-danger",
  "--borderColor-default",
  "--focus-outline-color",
  "--control-transparent-bgColor-hover",
  "--button-primary-bgColor-rest",
  "--button-primary-bgColor-hover",
  "--button-primary-fgColor-rest",
  "--prettylights-syntax-comment",
  "--prettylights-syntax-constant",
  "--prettylights-syntax-entity",
  "--prettylights-syntax-keyword",
] as const;

/** Where the popup keeps its last colors in each mode of the system, for the next time it opens. */
export const LAST_COLORS_KEYS: Record<ThemeType, string> = { light: "colors-light", dark: "colors-dark" };

export const SYSTEM_IS_DARK = "(prefers-color-scheme: dark)";
export const systemMode = (): ThemeType => (matchMedia(SYSTEM_IS_DARK).matches ? "dark" : "light");

const MIN_MARK_CONTRAST = 3;

/** The theme's colors for the popup, as GitHub's pages get them, but with text that is always readable. */
export function popupVariables(theme: Theme): Variables {
  const palette = buildPalette(theme);
  const all = { ...pageVariables(palette), ...syntaxStyles(theme.tokenRules, palette).variables };
  const on = (...names: string[]) => names.map((name) => flatten(all[name]!, palette.page));
  const correct = (name: string, backgrounds: string[], minimum?: number) => {
    all[name] = readable(flatten(all[name]!, palette.page), backgrounds, minimum);
  };
  const rows = on("--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover");
  correct("--fgColor-default", [...rows, ...on("--bgColor-neutral-muted")]);
  correct("--fgColor-muted", rows);
  // Not used for text, only for the edge of the row in use and for ticked boxes.
  correct("--fgColor-accent", on("--bgColor-default", "--bgColor-accent-muted"), MIN_MARK_CONTRAST);
  correct("--fgColor-danger", on("--bgColor-default"));
  correct("--focus-outline-color", rows, MIN_MARK_CONTRAST);
  // Only for signs and icons.
  for (const name of ["--fgColor-success", "--fgColor-attention"]) correct(name, on("--bgColor-default"), MIN_MARK_CONTRAST);
  correct("--button-primary-fgColor-rest", on("--button-primary-bgColor-rest", "--button-primary-bgColor-hover"));
  const { header, headerText } = palette;
  // The controls in the bar are shaded towards its text, at most this much.
  const control = mix(header, readableOn(header), 0.16);
  const barText = readable(headerText, [header, control]);
  const tabs = mix(header, barText, 0.12);
  return {
    ...Object.fromEntries(POPUP_VARIABLES.map((name) => [name, all[name]!])),
    // Names of the popup's own, because GitHub's menu bar only gives the usual variables other values.
    "--menuBar-bgColor": header,
    "--menuBar-fgColor": barText,
    // On a bar of medium brightness, the text can only be read when its background is shaded the other way.
    "--menuBar-tabs-bgColor": contrast(barText, tabs) >= MIN_TEXT_CONTRAST ? tabs : mix(header, readableOn(barText), 0.12),
    "--menuBar-focus-outline-color": readable(palette.focus, [header, control], MIN_MARK_CONTRAST),
    "--menuBar-fgColor-attention": readable(palette.yellow, [header], MIN_MARK_CONTRAST),
    "--menuBar-fgColor-danger": readable(palette.red, [header], MIN_MARK_CONTRAST),
  };
}
