import { expect, test } from "vitest";
import { contrast, flatten, isTransparent, luminance, mix, parseHex, readableOn, withAlpha } from "../../src/theme/color";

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

test("contrast matches WCAG reference values", () => {
  expect(luminance("#ffffff")).toBeCloseTo(1);
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
});

test("readableOn picks the text color with more contrast", () => {
  expect(readableOn("#50fa7b")).toBe("#000000");
  expect(readableOn("#1f3d88")).toBe("#ffffff");
});
