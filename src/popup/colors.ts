import { pageVariables, syntaxStyles, type Variables } from "../theme/github";
import { buildPalette } from "../theme/palette";
import type { Theme } from "../theme/types";

/** The variables of GitHub's that the popup is drawn with. popup.css has GitHub's own values for them. */
export const POPUP_VARIABLES = [
  "--bgColor-default",
  "--bgColor-accent-muted",
  "--bgColor-danger-muted",
  "--fgColor-default",
  "--fgColor-muted",
  "--fgColor-accent",
  "--fgColor-danger",
  "--borderColor-default",
  "--focus-outline-color",
  "--control-transparent-bgColor-hover",
  "--controlTrack-bgColor-rest",
  "--controlKnob-bgColor-rest",
  "--button-primary-bgColor-rest",
  "--button-primary-bgColor-hover",
  "--button-primary-fgColor-rest",
  "--prettylights-syntax-entity",
  "--prettylights-syntax-keyword",
  "--prettylights-syntax-string",
] as const;

/** Where the popup keeps its last colors for the next time it opens. */
export const LAST_COLORS_KEY = "colors";

/** The theme's colors for the popup, exactly as GitHub's pages get them. */
export function popupVariables(theme: Theme): Variables {
  const palette = buildPalette(theme);
  const all = { ...pageVariables(palette), ...syntaxStyles(theme.tokenRules, palette).variables };
  return Object.fromEntries(POPUP_VARIABLES.map((name) => [name, all[name]!]));
}
