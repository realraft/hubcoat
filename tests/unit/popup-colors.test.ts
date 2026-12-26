import { expect, test } from "vitest";
import { POPUP_VARIABLES, popupVariables } from "../../src/popup/colors";
import { contrast, flatten, mix } from "../../src/theme/color";
import { buildCss } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

/** What GitHub's pages get, from the page-wide rule, and from the one for the menu bar. */
function onGitHub(theme: Theme): Record<string, string> {
  const css = buildCss(theme);
  const value = (rule: string, name: string) => new RegExp(`^  ${name}: (\\S+) `, "m").exec(rule)![1]!;
  const page = /^:root, [^{]*\{[^}]*/m.exec(css)![0];
  const menuBar = /^:root \.AppHeader[^{]*\{[^}]*/m.exec(css)![0];
  const [bar, barText] = [value(menuBar, "background-color"), value(menuBar, "--fgColor-default")];
  return {
    ...Object.fromEntries(POPUP_VARIABLES.map((name) => [name, value(page, name)])),
    "--menuBar-bgColor": bar,
    "--menuBar-fgColor": barText,
    "--menuBar-tabs-bgColor": mix(bar, barText, 0.12),
    "--menuBar-focus-outline-color": value(page, "--focus-outline-color"),
    "--menuBar-fgColor-attention": value(page, "--fgColor-attention"),
    "--menuBar-fgColor-danger": value(page, "--fgColor-danger"),
  };
}

const SOLARIZED = { "editor.background": "#fdf6e3", "editor.foreground": "#657b83" };
const BLUE_BAR = { "editor.background": "#ffffff", "editor.foreground": "#333333", "titleBar.activeBackground": "#0b4f9c", "titleBar.activeForeground": "#dbe9ff" };
const FAINT = { "editor.background": "#222222", "editor.foreground": "#444444", "textLink.foreground": "#333333", "terminal.ansiRed": "#552222" };

test.each([
  ["catppuccin", "Catppuccin Mocha", []],
  ["dracula", "Dracula Theme", ["--menuBar-focus-outline-color"]],
  ["catppuccin", "Catppuccin Latte", ["--fgColor-muted", "--menuBar-fgColor", "--menuBar-tabs-bgColor", "--menuBar-focus-outline-color", "--menuBar-fgColor-attention", "--menuBar-fgColor-danger"]],
] as const)("%s: %s has the colors that GitHub gets, except for what is hard to see", async (fixture, label, different) => {
  const theme = await fixtureTheme(fixture, label);
  const popup = popupVariables(theme);
  const github = onGitHub(theme);
  expect(Object.keys(popup)).toEqual(Object.keys(github));
  expect(Object.keys(popup).filter((name) => popup[name] !== github[name])).toEqual(different);
});

const themes: [string, () => Theme | Promise<Theme>][] = [
  ["Catppuccin Latte", () => fixtureTheme("catppuccin", "Catppuccin Latte")],
  ["Catppuccin Mocha", () => fixtureTheme("catppuccin", "Catppuccin Mocha")],
  ["Dracula", () => fixtureTheme("dracula", "Dracula Theme")],
  ["a theme with two colors of little contrast", () => makeTheme(SOLARIZED)],
  ["a dark menu bar above a light page", () => makeTheme(BLUE_BAR)],
  ["a menu bar with text of little contrast", () => makeTheme({ ...BLUE_BAR, "titleBar.activeForeground": "#3a6fae" })],
  ["a theme with a faint focus color", () => makeTheme({ ...BLUE_BAR, focusBorder: "#9ab8dd" })],
  ...["#007acc", "#0078d4", "#777777", "#e91e63", "#2e7d32", "#d4380d"].map((bar) => [`a menu bar in ${bar}`, () => makeTheme({ ...BLUE_BAR, "titleBar.activeBackground": bar, "titleBar.activeForeground": "#ffffff" })] as [string, () => Theme]),
  ["a theme that nobody could read", () => makeTheme(FAINT)],
];

test.each(themes)("all text has enough contrast, and what is in use stands out, with %s", async (_, get) => {
  const variables = popupVariables(await get());
  const page = variables["--bgColor-default"]!;
  const color = (name: string) => flatten(variables[name]!, page);
  for (const [text, ...backgrounds] of [
    ["--fgColor-default", "--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover"],
    ["--fgColor-muted", "--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover"],
    ["--fgColor-danger", "--bgColor-default"],
    ["--button-primary-fgColor-rest", "--button-primary-bgColor-rest", "--button-primary-bgColor-hover"],
  ] as const) {
    for (const background of backgrounds) {
      expect(contrast(color(text), color(background)), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  }
  // The title, and the controls beside it, at rest and under the mouse.
  const bar = color("--menuBar-bgColor");
  const barText = color("--menuBar-fgColor");
  const tabs = color("--menuBar-tabs-bgColor");
  for (const background of [bar, tabs]) expect(contrast(barText, background), `the menu bar's text on ${background}`).toBeGreaterThanOrEqual(4.5);
  // Only the arrow of the back button.
  expect(contrast(barText, mix(bar, barText, 0.16))).toBeGreaterThanOrEqual(3);
  for (const background of ["--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover"]) {
    expect(contrast(color("--focus-outline-color"), color(background)), `the focus on ${background}`).toBeGreaterThanOrEqual(3);
  }
  for (const background of [bar, tabs]) expect(contrast(color("--menuBar-focus-outline-color"), background), `the focus in the menu bar on ${background}`).toBeGreaterThanOrEqual(3);
  // The warning sign beside the title.
  for (const name of ["--menuBar-fgColor-attention", "--menuBar-fgColor-danger"]) expect(contrast(color(name), bar), name).toBeGreaterThanOrEqual(3);
  // The signs in the preview of the file icons.
  for (const name of ["--fgColor-success", "--fgColor-attention"]) expect(contrast(color(name), page), name).toBeGreaterThanOrEqual(3);
  // The edge of the row in use, ticked boxes, and the icon on a button for removing.
  for (const name of ["--bgColor-default", "--bgColor-accent-muted"]) expect(contrast(color("--fgColor-accent"), color(name))).toBeGreaterThanOrEqual(3);
  expect(contrast(color("--fgColor-danger"), color("--bgColor-danger-muted"))).toBeGreaterThan(3);
});
