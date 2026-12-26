/** Colors are #rrggbb or #rrggbbaa strings, as produced by parseHex. */

type Channels = [red: number, green: number, blue: number, alpha: number];

/** Returns the color as lowercase #rrggbb or #rrggbbaa, or undefined if it is not a hex color. */
export function parseHex(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const digits = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value.trim())?.[1]?.toLowerCase();
  if (!digits) return undefined;
  const full = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return `#${full.length === 8 && full.endsWith("ff") ? full.slice(0, 6) : full}`;
}

function channels(color: string): Channels {
  const at = (index: number) => Number.parseInt(color.slice(index, index + 2), 16);
  return [at(1), at(3), at(5), color.length === 9 ? at(7) / 255 : 1];
}

function toHex(red: number, green: number, blue: number, alpha = 1): string {
  const hex = (value: number) => Math.round(value).toString(16).padStart(2, "0");
  return `#${hex(red)}${hex(green)}${hex(blue)}${alpha < 1 ? hex(alpha * 255) : ""}`;
}

/** Draws a possibly transparent color over an opaque background. */
export function flatten(color: string, background: string): string {
  const [red, green, blue, alpha] = channels(color);
  const [backRed, backGreen, backBlue] = channels(background);
  const over = (top: number, bottom: number) => top * alpha + bottom * (1 - alpha);
  return toHex(over(red, backRed), over(green, backGreen), over(blue, backBlue));
}

/** Moves an opaque color towards another: 0 keeps it, 1 replaces it. */
export function mix(color: string, target: string, amount: number): string {
  return flatten(withAlpha(target, amount), color);
}

export function withAlpha(color: string, alpha: number): string {
  const [red, green, blue] = channels(color);
  return toHex(red, green, blue, alpha);
}

/** The most see-through color that looks the same on the background. */
export function seeThrough(color: string, background: string): string {
  const [target, back] = [channels(flatten(color, background)), channels(background)];
  // Black or white in one of the channels needs the least of the color.
  const needed = [0, 1, 2].map((at) => (target[at]! > back[at]! ? (target[at]! - back[at]!) / (255 - back[at]!) : (back[at]! - target[at]!) / (back[at]! || 1)));
  const alpha = Math.ceil(Math.max(...needed) * 255) / 255;
  const top = (at: number) => (alpha === 0 ? back[at]! : Math.min(255, Math.max(0, back[at]! + (target[at]! - back[at]!) / alpha)));
  return toHex(top(0), top(1), top(2), alpha);
}

/** Makes a color that can be transparent even more so: 1 keeps it, 0 leaves nothing of it. */
export function fade(color: string, share: number): string {
  return withAlpha(color, channels(color)[3] * share);
}

export function isTransparent(color: string): boolean {
  return channels(color)[3] === 0;
}

/** Where the color is on the color wheel, in degrees. Red is 0, green 120 and blue 240. */
export function hue(color: string): number {
  const [red, green, blue] = channels(color);
  const most = Math.max(red, green, blue);
  const range = most - Math.min(red, green, blue);
  if (range === 0) return 0;
  if (most === red) return (((green - blue) / range + 6) % 6) * 60;
  return (most === green ? (blue - red) / range + 2 : (red - green) / range + 4) * 60;
}

/** How far apart two colors are on the color wheel, from 0 to 180 degrees. */
export function hueDistance(first: string, second: string): number {
  const distance = Math.abs(hue(first) - hue(second));
  return Math.min(distance, 360 - distance);
}

/** How far the color is from gray, from 0 to 1. */
export function saturation(color: string): number {
  const [red, green, blue] = channels(color);
  return (Math.max(red, green, blue) - Math.min(red, green, blue)) / 255;
}

/** WCAG relative luminance, from 0 (black) to 1 (white). */
export function luminance(color: string): number {
  const linear = (value: number) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  const [red, green, blue] = channels(color);
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Black or white, whichever is easier to read on the background. */
export function readableOn(background: string): string {
  return contrast("#000000", background) >= contrast("#ffffff", background) ? "#000000" : "#ffffff";
}

export const MIN_TEXT_CONTRAST = 4.5;

/** The contrast that text needs on a background next to the page. Text that is faint on the page itself needs less. */
export function enough(text: string, page: string, share = 0.85): number {
  return Math.min(MIN_TEXT_CONTRAST, contrast(text, page) * share);
}

/** Moves the color towards the target, black or white by default, only as far as needed to read it on all the backgrounds. */
export function readable(color: string, backgrounds: string[], minimum = MIN_TEXT_CONTRAST, target = readableOn(backgrounds[0]!)): string {
  for (let step = 0; step < 20; step++) {
    const result = mix(color, target, step / 20);
    if (backgrounds.every((background) => contrast(result, background) >= minimum)) return result;
  }
  return target;
}
