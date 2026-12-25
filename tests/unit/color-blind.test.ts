import { expect, test } from "vitest";
import { colorBlindVariables } from "../../src/theme/color-blind";
import { hue } from "../../src/theme/color";
import { buildPalette } from "../../src/theme/palette";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

const variables = (theme: Theme, name: "colorblind" | "tritanopia") => colorBlindVariables(theme, buildPalette(theme), name);

test.each([
  ["catppuccin", "Catppuccin Latte", "#1e66f5", "#fe640b"],
  ["catppuccin", "Catppuccin Mocha", "#74a8fc", "#fab387"],
  ["dracula", "Dracula Theme", "#8be9fe", "#ffb86c"],
] as const)("%s: %s has its own blue and orange instead of green and red", async (fixture, label, blue, orange) => {
  const theme = await fixtureTheme(fixture, label);
  const { green, red } = buildPalette(theme);
  const result = variables(theme, "colorblind");
  expect(result).toMatchObject({
    "--fgColor-success": blue, "--button-primary-bgColor-rest": blue, "--prettylights-syntax-markup-inserted-text": blue,
    "--fgColor-danger": orange, "--fgColor-open": orange, "--prettylights-syntax-markup-deleted-text": orange,
  });
  expect(Object.values(result)).not.toContain(green);
  expect(Object.values(result)).not.toContain(red);
  // Blue and red can be told apart with tritanopia, so red stays.
  expect(variables(theme, "tritanopia")).toMatchObject({ "--fgColor-success": blue, "--fgColor-open": red });
  expect(variables(theme, "tritanopia")).not.toHaveProperty("--fgColor-danger");
});

test("lines in diffs are blue and orange, even if the theme sets them", () => {
  const theme = makeTheme({ "editor.background": "#ffffff", "diffEditor.insertedLineBackground": "#00ff0033", "diffEditor.removedLineBackground": "#ff000033" });
  const result = variables(theme, "colorblind");
  for (const part of ["Line", "Num", "Word"]) {
    expect(Math.abs(hue(result[`--diffBlob-addition${part}-bgColor`]!) - 212)).toBeLessThan(10);
    expect(Math.abs(hue(result[`--diffBlob-deletion${part}-bgColor`]!) - 24)).toBeLessThan(10);
  }
});

test("a theme without a blue or an orange that can be seen gets GitHub's", () => {
  const colors = { "editor.background": "#ffffff", "editor.foreground": "#333333", a: "#0969da80", b: "#ddeeff", c: "#8899aa" };
  expect(variables(makeTheme(colors), "colorblind")).toMatchObject({ "--fgColor-success": "#0969da", "--fgColor-danger": "#bc4c00" });
  expect(variables(makeTheme({ "editor.background": "#111111" }, "dark"), "colorblind")).toMatchObject({ "--fgColor-success": "#58a6ff", "--fgColor-danger": "#db6d28" });
});
