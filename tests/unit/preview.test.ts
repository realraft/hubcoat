import { expect, test } from "vitest";
import { previewColors } from "../../src/popup/preview";
import { buildCss } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

const VARIABLES = ["--bgColor-default", "--fgColor-default", "--fgColor-accent", "--button-primary-bgColor-rest", "--bgColor-danger-emphasis"];

function expectSameAsOnGitHub(theme: Theme): void {
  const css = buildCss(theme);
  const { menuBar, page, dots } = previewColors(theme);
  expect(menuBar).toBe(/^:root \.AppHeader[^{]*\{[^}]*^  background-color: (\S+) /m.exec(css)![1]);
  expect([page, ...dots]).toEqual(VARIABLES.map((name) => new RegExp(`^  ${name}: (\\S+) `, "m").exec(css)![1]));
}

test.each([
  ["catppuccin", "Catppuccin Latte"],
  ["catppuccin", "Catppuccin Mocha"],
  ["dracula", "Dracula Theme"],
] as const)("%s: %s has the colors it gives GitHub", async (fixture, label) => {
  expectSameAsOnGitHub(await fixtureTheme(fixture, label));
});

test("uses the theme's own colors, with green third and red last in every theme", async () => {
  expect(previewColors(await fixtureTheme("catppuccin", "Catppuccin Mocha"))).toEqual({
    menuBar: "#11111b",
    page: "#1e1e2e",
    dots: ["#cdd6f4", "#89b4fa", "#a6e3a1", "#f38ba8"],
  });
  expect(previewColors(await fixtureTheme("dracula", "Dracula Theme"))).toEqual({
    menuBar: "#21222c",
    page: "#282a36",
    dots: ["#f8f8f2", "#bd93f9", "#50fa7b", "#ff5555"],
  });
});

test("is complete for a theme with only two colors", () => {
  const theme = makeTheme({ "editor.background": "#fdf6e3", "editor.foreground": "#586e75" });
  expectSameAsOnGitHub(theme);
  expect(previewColors(theme)).toEqual({ menuBar: "#f7f1df", page: "#fdf6e3", dots: ["#586e75", "#006ab1", "#107c10", "#cd3131"] });
});
