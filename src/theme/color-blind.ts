import { contrast, hue, saturation } from "./color";
import { buttonIcons, type LogColor, logColors, pageVariables, sideBarColors, syntaxStyles, type Variables } from "./github";
import { type Palette, withStatusColors } from "./palette";
import type { Theme, ThemeType } from "./types";

/** GitHub's themes for color blindness, by a part of their names. The first is for red and green, the second for blue. */
export const COLOR_BLIND_THEMES = ["colorblind", "tritanopia"] as const;

/** GitHub's own colors in these themes, for VS Code themes without a suitable one. */
const GITHUB_COLORS: Record<ThemeType, { blue: string; orange: string }> = {
  light: { blue: "#0969da", orange: "#bc4c00" },
  dark: { blue: "#58a6ff", orange: "#db6d28" },
};

/** The part of the color wheel that counts as each color, and the hue that GitHub uses. */
const BLUE = { from: 185, best: 212, to: 250 };
const ORANGE = { from: 12, best: 24, to: 45 };

const MIN_CONTRAST = 2.5;
const MIN_SATURATION = 0.3;

type ColorBlindTheme = (typeof COLOR_BLIND_THEMES)[number];

/**
 * The palette for someone who has chosen one of these themes on GitHub. As there, blue stands for green, and orange
 * for red where red is hard to see, but both are the VS Code theme's own.
 */
function colorBlindPalette(theme: Theme, palette: Palette, name: ColorBlindTheme): Palette {
  const own = GITHUB_COLORS[theme.type];
  return withStatusColors(palette, {
    green: findColor(theme, palette.page, BLUE) ?? own.blue,
    red: name === "colorblind" ? (findColor(theme, palette.page, ORANGE) ?? own.orange) : palette.red,
  });
}

/** The side bar has its own versions of the status colors, so they have to be replaced there too. */
export function colorBlindSideBar(theme: Theme, palette: Palette, name: ColorBlindTheme): Variables {
  return sideBarColors(colorBlindPalette(theme, palette, name));
}

/** Buttons have their own versions too. Open is red, as on the page. */
export function colorBlindButtons(theme: Theme, palette: Palette, name: ColorBlindTheme): Variables {
  const p = colorBlindPalette(theme, palette, name);
  return { ...buttonIcons(p), "--fgColor-open": buttonIcons({ ...p, green: p.red })["--fgColor-open"]! };
}

/** The colors in logs that GitHub replaces in these themes. */
export function colorBlindLogColors(theme: Theme, palette: Palette, name: ColorBlindTheme): LogColor[] {
  const { green, red } = colorBlindPalette(theme, palette, name);
  return logColors(theme, palette).flatMap((each) => {
    if (each.name.includes("green")) return { ...each, color: green };
    return each.name.includes("red") && name === "colorblind" ? { ...each, color: red } : [];
  });
}

/** The page's variables that differ from the usual ones. */
export function colorBlindVariables(theme: Theme, palette: Palette, name: ColorBlindTheme): Variables {
  const p = colorBlindPalette(theme, palette, name);
  const usual = variables(theme, palette);
  const changed = Object.entries(variables(theme, p)).filter(([name, value]) => value !== usual[name]);
  return {
    ...Object.fromEntries(changed),
    "--prettylights-syntax-markup-inserted-text": p.green,
    "--prettylights-syntax-markup-deleted-text": p.red,
    // Open and closed are told apart by one color and gray.
    "--fgColor-open": "var(--fgColor-danger)",
    "--bgColor-open-emphasis": "var(--bgColor-danger-emphasis)",
    "--bgColor-open-muted": "var(--bgColor-danger-muted)",
    "--borderColor-open-emphasis": p.red,
    "--borderColor-open-muted": "var(--borderColor-danger-muted)",
    "--fgColor-closed": "var(--fgColor-muted)",
    "--bgColor-closed-emphasis": "var(--bgColor-neutral-emphasis)",
    "--bgColor-closed-muted": "var(--bgColor-neutral-muted)",
    "--borderColor-closed-emphasis": "var(--borderColor-emphasis)",
    "--borderColor-closed-muted": "var(--borderColor-muted)",
    // Usually blue, which now stands for added lines.
    "--diffBlob-hunkLine-bgColor": "var(--bgColor-muted)",
    "--diffBlob-hunkNum-bgColor-rest": "var(--controlTrack-bgColor-rest)",
    "--diffBlob-hunkNum-bgColor-hover": "var(--controlTrack-bgColor-active)",
    "--diffBlob-hunkNum-fgColor-hover": "var(--fgColor-default)",
  };
}

function variables(theme: Theme, palette: Palette): Variables {
  return { ...pageVariables(palette), ...syntaxStyles(theme.tokenRules, palette).variables };
}

/** The theme's color that is closest to the wanted hue, from its interface and its code. */
function findColor({ colors, tokenRules }: Theme, page: string, { from, best, to }: typeof BLUE): string | undefined {
  const distance = (color: string) => Math.abs(hue(color) - best);
  return [...Object.values(colors), ...tokenRules.map(({ foreground }) => foreground)]
    .filter((color) => color !== undefined)
    // Transparent colors are meant to be mixed with others.
    .filter((color) => color.length === 7 && hue(color) >= from && hue(color) <= to)
    .filter((color) => saturation(color) >= MIN_SATURATION && contrast(color, page) >= MIN_CONTRAST)
    .sort((a, b) => distance(a) - distance(b))[0];
}
