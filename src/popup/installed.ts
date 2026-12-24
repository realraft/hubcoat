import { isGeneric } from "../theme/font";

const SAMPLE = "mmmmiiiiWWW@#0Oil1";

/**
 * Whether the browser can draw the font. A missing font is drawn in the fallback, so its text is as
 * wide as the fallback's every time. document.fonts.check() also returns true for missing fonts.
 */
export function isInstalled(name: string): boolean {
  if (isGeneric(name)) return true;
  const context = document.createElement("canvas").getContext("2d")!;
  const width = (fonts: string) => {
    context.font = `40px ${fonts}`;
    return context.measureText(SAMPLE).width;
  };
  return ["monospace", "serif", "sans-serif"].some((fallback) => width(`"${name}", ${fallback}`) !== width(fallback));
}
