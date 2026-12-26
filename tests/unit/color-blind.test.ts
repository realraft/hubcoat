import { expect, test } from "vitest";
import { colorBlindSideBar, colorBlindVariables } from "../../src/theme/color-blind";
import { contrast, hue, hueDistance } from "../../src/theme/color";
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
    "--button-primary-bgColor-rest": blue, "--prettylights-syntax-markup-inserted-text": blue, "--bgColor-open-emphasis": "var(--bgColor-danger-emphasis)", "--prettylights-syntax-markup-deleted-text": orange,
    "--fgColor-open": "var(--fgColor-danger)",
  });
  for (const [name, fill, color] of [["--fgColor-success", "--bgColor-success-emphasis", blue], ["--fgColor-danger", "--bgColor-danger-emphasis", orange]] as const) {
    expect(hueDistance(result[name]!, color)).toBeLessThan(5);
    expect(hueDistance(result[fill]!, color)).toBeLessThan(5);
    expect(contrast(result[name]!, buildPalette(theme).page)).toBeGreaterThanOrEqual(4.5);
    // The icons of added and removed files in a file tree.
    expect(hueDistance(colorBlindSideBar(theme, buildPalette(theme), "colorblind")[name]!, color)).toBeLessThan(5);
  }
  expect(Object.values(result)).not.toContain(green);
  expect(Object.values(result)).not.toContain(red);
  // Blue and red can be told apart with tritanopia, so red stays.
  expect(variables(theme, "tritanopia")).toMatchObject({ "--button-primary-bgColor-rest": blue, "--prettylights-syntax-markup-deleted-text": red });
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
  expect(variables(makeTheme(colors), "colorblind")).toMatchObject({ "--prettylights-syntax-markup-inserted-text": "#0969da", "--prettylights-syntax-markup-deleted-text": "#bc4c00" });
  expect(variables(makeTheme({ "editor.background": "#111111" }, "dark"), "colorblind")).toMatchObject({ "--prettylights-syntax-markup-inserted-text": "#58a6ff", "--prettylights-syntax-markup-deleted-text": "#db6d28" });
});
