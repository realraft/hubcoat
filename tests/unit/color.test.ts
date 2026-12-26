import { expect, test } from "vitest";
import { contrast, flatten, isTransparent, luminance, mix, parseHex, readableOn, seeThrough, withAlpha, readable } from "../../src/theme/color";

test("parseHex normalizes every hex form", () => {
  expect(parseHex("#ABC")).toBe("#aabbcc");
  expect(parseHex("#abcd")).toBe("#aabbccdd");
  expect(parseHex("#A1B2C3")).toBe("#a1b2c3");
  expect(parseHex("#a1b2c380")).toBe("#a1b2c380");
  expect(parseHex("#a1b2c3ff")).toBe("#a1b2c3");
});

test.each(["", "red", "#12", "#12345", "rgb(0,0,0)", "#fff;}body{display:none", "url(x)", null, 5])(
  "parseHex rejects %j",
  (value) => expect(parseHex(value)).toBeUndefined(),
);

test("flatten and mix blend colors", () => {
  expect(flatten("#00000080", "#ffffff")).toBe("#7f7f7f");
  expect(flatten("#123456", "#ffffff")).toBe("#123456");
  expect(mix("#000000", "#ffffff", 0)).toBe("#000000");
  expect(mix("#000000", "#ffffff", 1)).toBe("#ffffff");
  expect(mix("#000000", "#ffffff", 0.2)).toBe("#333333");
});

test("withAlpha and isTransparent handle opacity", () => {
  expect(withAlpha("#112233", 0.5)).toBe("#11223380");
  expect(isTransparent("#11223300")).toBe(true);
  expect(isTransparent("#112233")).toBe(false);
});

test.each([
  ["Dracula's solid selection", "#44475a", "#282a36"],
  ["a darker color on a light page", "#c9d0e0", "#eff1f5"],
  ["one that is see-through already", "#9399b240", "#1e1e2e"],
  ["black", "#ffffff", "#000000"],
  ["white", "#000000", "#ffffff"],
  ["the page's own color", "#282a36", "#282a36"],
])("seeThrough looks the same on the background: %s", (_, color, background) => {
  const result = seeThrough(color, background);
  const channels = (of: string) => of.slice(1).match(/../g)!.map((part) => Number.parseInt(part, 16));
  const wanted = channels(flatten(color, background));
  for (const [at, channel] of channels(flatten(result, background)).entries()) expect(Math.abs(channel - wanted[at]!)).toBeLessThanOrEqual(1);
});

test("contrast matches WCAG reference values", () => {
  expect(luminance("#ffffff")).toBeCloseTo(1);
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
});

test("readable changes a color only as far as needed", () => {
  expect(readable("#a6e3a1", ["#1e1e2e"])).toBe("#a6e3a1");
  const darker = readable("#40a02b", ["#eff1f5", "#e6e9ef"]);
  expect(contrast(darker, "#e6e9ef")).toBeGreaterThanOrEqual(4.5);
  expect(contrast(darker, "#e6e9ef")).toBeLessThan(5);
  expect(readable("#777777", ["#888888"], 4.5, "#999999")).toBe("#999999");
});

test("readableOn picks the text color with more contrast", () => {
  expect(readableOn("#50fa7b")).toBe("#000000");
  expect(readableOn("#1f3d88")).toBe("#ffffff");
});
