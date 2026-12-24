import { contrast, mix } from "../theme/color";
import { pageVariables, type Variables } from "../theme/github";
import { buildPalette } from "../theme/palette";
import type { Theme } from "../theme/types";

/** The variables of GitHub's that the popup is drawn with. popup.css has GitHub's own values for them. */
export const POPUP_VARIABLES = [
  "--bgColor-default",
  "--bgColor-muted",
  "--fgColor-default",
  "--fgColor-muted",
  "--fgColor-accent",
  "--fgColor-danger",
  "--borderColor-default",
  "--focus-outline-color",
  "--button-primary-bgColor-rest",
  "--button-primary-bgColor-hover",
  "--button-primary-fgColor-rest",
] as const;

/** Where the popup keeps its last colors for the next time it opens. */
export const LAST_COLORS_KEY = "colors";

/** GitHub's own muted background differs from its page by a little more than this. */
const MIN_HIGHLIGHT_CONTRAST = 1.05;
const MIN_TEXT_CONTRAST = 4.5;

/** The theme's colors for the popup, exactly as GitHub's pages get them. */
export function popupVariables(theme: Theme): Variables {
  const palette = buildPalette(theme);
  const all = pageVariables(palette);
  const { page, text, side } = palette;
  // It marks the selected tab and the item in use, so unlike on GitHub, it always has to stand out.
  if (contrast(side, page) < MIN_HIGHLIGHT_CONTRAST || contrast(side, text) < MIN_TEXT_CONTRAST) {
    all["--bgColor-muted"] = mix(page, text, 0.1);
  }
  return Object.fromEntries(POPUP_VARIABLES.map((name) => [name, all[name]!]));
}
