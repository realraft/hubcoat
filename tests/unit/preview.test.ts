import { expect, test } from "vitest";
import { previewColors } from "../../src/popup/preview";
import { buildCss } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

const VARIABLES = [
  "--bgColor-default", "--fgColor-default",
  "--prettylights-syntax-keyword", "--prettylights-syntax-string", "--prettylights-syntax-entity",
];

function expectSameAsOnGitHub(theme: Theme): void {
  const css = buildCss(theme);
  const { page, code } = previewColors(theme);
  expect([page, ...code]).toEqual(VARIABLES.map((name) => new RegExp(`^  ${name}: (\\S+) `, "m").exec(css)![1]));
}

test.each([
  ["catppuccin", "Catppuccin Latte"],
  ["catppuccin", "Catppuccin Mocha"],
  ["dracula", "Dracula Theme"],
] as const)("%s: %s has the colors it gives GitHub", async (fixture, label) => {
  expectSameAsOnGitHub(await fixtureTheme(fixture, label));
});

test("uses the theme's own colors", async () => {
  expect(previewColors(await fixtureTheme("catppuccin", "Catppuccin Mocha"))).toEqual({
    page: "#1e1e2e",
    code: ["#cdd6f4", "#cba6f7", "#a6e3a1", "#89b4fa"],
  });
});

test("is complete for a theme with only two colors", () => {
  const theme = makeTheme({ "editor.background": "#fdf6e3", "editor.foreground": "#586e75" });
  expectSameAsOnGitHub(theme);
  expect(previewColors(theme)).toEqual({ page: "#fdf6e3", code: Array(4).fill("#586e75") });
});
