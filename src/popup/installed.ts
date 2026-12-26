import { browser } from "#browser";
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

const SYMBOLS = ["!=", "==", "===", "!==", "=>", "->", "<=", ">=", "&&", "||", "::", "//"];

/** How much of the drawing changes when symbols are joined: nearly all of it. Without ligatures, nothing does. */
const MIN_CHANGE = 0.1;

const canvas = new OffscreenCanvas(200, 100);

/** Whether the font joins any of these symbols that code is made of. Compares them drawn together and one by one. */
export function hasLigatures(name: string, all = SYMBOLS): boolean {
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.font = `50px "${name}", monospace`;
  context.fontKerning = "none";
  const opacity = (parts: Iterable<string>) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    let x = 20;
    for (const part of parts) {
      context.fillText(part, x, 65);
      x += context.measureText(part).width;
    }
    return context.getImageData(0, 0, canvas.width, canvas.height).data.filter((_, index) => index % 4 === 3);
  };
  return all.some((symbols) => {
    const joined = opacity([symbols]);
    const separate = opacity(symbols);
    let drawn = 0;
    let changed = 0;
    for (const [index, value] of joined.entries()) {
      drawn += Math.max(value, separate[index]!);
      changed += Math.abs(value - separate[index]!);
    }
    return changed > drawn * MIN_CHANGE;
  });
}

function isFixedWidth(name: string): boolean {
  // Serif as the fallback, so that a font without these letters does not count.
  return width(`"${name}", serif`, "iiiiiiii") === width(`"${name}", serif`, "MMMMMMMM");
}

/** The font, if it is installed and can be used for text. */
export function installedFont(name: string): InstalledFont | undefined {
  if (!isFontName(name) || SYMBOL_FONTS.test(name) || !isInstalled(name)) return undefined;
  return { name, fixedWidth: isFixedWidth(name) };
}

/** The installed fonts to offer that can be used for text, by name, in parts because measuring them takes a moment. */
export async function* installedFonts(): AsyncGenerator<InstalledFont[]> {
  const names = [...new Set(await browser.fontNames())].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  let part: InstalledFont[] = [];
  let start = performance.now();
  for (const name of names) {
    const font = installedFont(name);
    if (font) part.push(font);
    if (performance.now() - start < MAX_BUSY_MS) continue;
    yield part;
    part = [];
    await new Promise((resolve) => setTimeout(resolve));
    start = performance.now();
  }
  yield part;
}
