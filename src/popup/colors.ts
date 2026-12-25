import { contrast, flatten, mix, readableOn } from "../theme/color";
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
  "--prettylights-syntax-comment",
  "--prettylights-syntax-constant",
  "--prettylights-syntax-entity",
  "--prettylights-syntax-keyword",
  "--prettylights-syntax-string",
] as const;

/** Where the popup keeps its last colors for the next time it opens. */
export const LAST_COLORS_KEY = "colors";

const MIN_TEXT_CONTRAST = 4.5;

/** The theme's colors for the popup, as GitHub's pages get them, but with text that is always readable. */
export function popupVariables(theme: Theme): Variables {
  const palette = buildPalette(theme);
  const all = { ...pageVariables(palette), ...syntaxStyles(theme.tokenRules, palette).variables };
  const on = (...names: string[]) => names.map((name) => flatten(all[name]!, palette.page));
  const correct = (name: string, backgrounds: string[]) => {
    all[name] = readable(flatten(all[name]!, palette.page), backgrounds);
  };
  const rows = on("--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover");
  correct("--fgColor-default", [...rows, ...on("--controlTrack-bgColor-rest", "--controlKnob-bgColor-rest")]);
  correct("--fgColor-muted", rows);
  correct("--fgColor-accent", on("--bgColor-default", "--control-transparent-bgColor-hover"));
  correct("--fgColor-danger", on("--bgColor-default"));
  correct("--button-primary-fgColor-rest", on("--button-primary-bgColor-rest", "--button-primary-bgColor-hover"));
  return Object.fromEntries(POPUP_VARIABLES.map((name) => [name, all[name]!]));
}

/** Moves the color towards black or white, only as far as needed to read it on all the backgrounds. */
function readable(color: string, backgrounds: string[]): string {
  const target = readableOn(backgrounds[0]!);
  for (let step = 0; step < 20; step++) {
    const result = mix(color, target, step / 20);
    if (backgrounds.every((background) => contrast(result, background) >= MIN_TEXT_CONTRAST)) return result;
  }
  return target;
}
