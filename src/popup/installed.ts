import { isFontName } from "../theme/font";

export interface InstalledFont {
  name: string;
  /** Whether all its letters are equally wide, as in fonts made for code. */
  fixedWidth: boolean;
}

const SAMPLE = "mmmmiiiiWWW@#0Oil1";
const FALLBACKS = ["monospace", "serif", "sans-serif"];

/** Draw symbols in place of letters. */
const SYMBOL_FONTS = /^(marlett|symbol|webdings|wingdings( [23])?)$/i;

/** How long to measure fonts before letting the page respond again. */
const MAX_BUSY_MS = 30;

const context = document.createElement("canvas").getContext("2d")!;

function width(fonts: string, text: string): number {
  context.font = `40px ${fonts}`;
  return context.measureText(text).width;
}

/**
 * Whether the browser can draw the font. A missing font is drawn in the fallback, so its text is as
 * wide as the fallback's every time. document.fonts.check() also returns true for missing fonts.
 */
export function isInstalled(name: string): boolean {
  return FALLBACKS.some((fallback) => width(`"${name}", ${fallback}`, SAMPLE) !== width(fallback, SAMPLE));
}

/** The first of the fonts in a CSS font list that is installed. */
export function firstInstalled(fonts: string): string | undefined {
  return fonts.split(",").map((name) => name.replaceAll('"', "").trim()).find(isInstalled);
}

function isFixedWidth(name: string): boolean {
  // Serif as the fallback, so that a font without these letters does not count.
  return width(`"${name}", serif`, "iiiiiiii") === width(`"${name}", serif`, "MMMMMMMM");
}

/** Every installed font that can be used for text, by name, in parts because measuring them takes a moment. */
export async function* installedFonts(): AsyncGenerator<InstalledFont[]> {
  const listed = (await chrome.fontSettings.getFontList()).map(({ fontId }) => fontId);
  const names = [...new Set(listed)]
    .filter((name) => isFontName(name) && !SYMBOL_FONTS.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  let part: InstalledFont[] = [];
  let start = performance.now();
  for (const name of names) {
    if (isInstalled(name)) part.push({ name, fixedWidth: isFixedWidth(name) });
    if (performance.now() - start < MAX_BUSY_MS) continue;
    yield part;
    part = [];
    await new Promise((resolve) => setTimeout(resolve));
    start = performance.now();
  }
  yield part;
}
