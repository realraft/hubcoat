import { expect, test } from "vitest";
import { colorBlindLogColors } from "../../src/theme/color-blind";
import { type LogColor, logColors, logVariables } from "../../src/theme/github";
import { buildPalette } from "../../src/theme/palette";
import { fixtureTheme, makeTheme } from "./helpers";

const byName = (colors: LogColor[]) => Object.fromEntries(colors.map(({ name, color }) => [name.replace("--color-ansi-", ""), color]));

test("takes all of the theme's terminal colors", async () => {
  const theme = await fixtureTheme("dracula", "Dracula Theme");
  expect(byName(logColors(theme, buildPalette(theme)))).toEqual({
    black: "#21222c", red: "#ff5555", green: "#50fa7b", yellow: "#f1fa8c", blue: "#bd93f9", magenta: "#ff79c6", cyan: "#8be9fd", white: "#f8f8f2",
    "black-bright": "#6272a4", "red-bright": "#ff6e6e", "green-bright": "#69ff94", "yellow-bright": "#ffffa5", "blue-bright": "#d6acff",
    "magenta-bright": "#ff92df", "cyan-bright": "#a4ffff", "white-bright": "#ffffff", gray: "#6272a4",
  });
});

test("has GitHub's own colors for the ones that a theme leaves out or makes invisible", () => {
  const find = (colors: Record<string, string>, type: "light" | "dark") => {
    const theme = makeTheme(colors, type);
    return byName(logColors(theme, buildPalette(theme)));
  };
  expect(find({}, "dark")).toMatchObject({ red: "#ff7b72", "white-bright": "#ffffff", gray: "#656c76" });
  expect(find({}, "light")).toMatchObject({ red: "#cf222e", "white-bright": "#818b98", gray: "#59636e" });
  expect(find({ "editor.background": "#000000", "terminal.ansiRed": "#ff000080", "terminal.ansiGreen": "#00ff0000" }, "dark")).toMatchObject({ red: "#800000", green: "#3fb950" });
});

test("strengthens text only as far as needed", () => {
  const theme = makeTheme({ "editor.background": "#1e1e2e", "terminal.ansiBlack": "#1e1e2e", "terminal.ansiRed": "#f38ba8" }, "dark");
  const palette = buildPalette(theme);
  const text = logVariables(logColors(theme, palette), palette);
  expect(text["--color-ansi-red"]).toBe("#f38ba8");
  expect(text["--color-ansi-black"]).toMatch(/^#8/);
});

test("replaces the same colors as GitHub's themes for color blindness", async () => {
  const theme = await fixtureTheme("catppuccin", "Catppuccin Mocha");
  const find = (name: "colorblind" | "tritanopia") => byName(colorBlindLogColors(theme, buildPalette(theme), name));
  expect(find("colorblind")).toEqual({ green: "#74a8fc", "green-bright": "#74a8fc", red: "#fab387", "red-bright": "#fab387" });
  expect(find("tritanopia")).toEqual({ green: "#74a8fc", "green-bright": "#74a8fc" });
});
