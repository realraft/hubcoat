import { expect, test } from "vitest";
import { POPUP_VARIABLES, popupVariables } from "../../src/popup/colors";
import { contrast } from "../../src/theme/color";
import { buildCss } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme } from "./helpers";

const theme = (colors: Record<string, string>, type: Theme["type"] = "light"): Theme => ({
  id: "a", name: "a", type, colors, tokenRules: [],
});

/** What GitHub's pages get, from the page-wide rule at the start of the stylesheet. */
function onGitHub(theme: Theme): Record<string, string> {
  const css = buildCss(theme).split("}")[0]!;
  return Object.fromEntries(POPUP_VARIABLES.map((name) => [name, new RegExp(`^  ${name}: (\\S+) `, "m").exec(css)![1]!]));
}

test.each([
  ["catppuccin", "Catppuccin Latte"],
  ["catppuccin", "Catppuccin Mocha"],
  ["dracula", "Dracula Theme"],
] as const)("%s: %s gives the popup the colors it gives GitHub", async (fixture, label) => {
  const theme = await fixtureTheme(fixture, label);
  expect(popupVariables(theme)).toEqual(onGitHub(theme));
});

test("uses the theme's own colors", async () => {
  expect(popupVariables(await fixtureTheme("catppuccin", "Catppuccin Latte"))).toMatchObject({
    "--bgColor-default": "#eff1f5",
    "--bgColor-muted": "#e6e9ef",
    "--fgColor-default": "#4c4f69",
    "--fgColor-accent": "#1e66f5",
    "--fgColor-danger": "#d20f39",
    "--focus-outline-color": "#8839ef",
    "--button-primary-bgColor-rest": "#40a02b",
  });
});

test.each([
  ["has only two colors", { "editor.background": "#fdf6e3", "editor.foreground": "#586e75" }],
  ["has a side bar like its page", { "editor.background": "#fdf6e3", "editor.foreground": "#586e75", "sideBar.background": "#fdf6e4" }],
  ["has a dark side bar beside a light page", { "editor.background": "#ffffff", "editor.foreground": "#222222", "sideBar.background": "#222b33" }],
])("what is in use stands out and stays readable when the theme %s", (_, colors) => {
  const variables = popupVariables(theme(colors));
  const [page, highlight, text] = ["--bgColor-default", "--bgColor-muted", "--fgColor-default"].map((name) => variables[name]!);
  expect(contrast(highlight!, page!)).toBeGreaterThan(1.05);
  expect(contrast(highlight!, text!)).toBeGreaterThan(contrast(page!, text!) * 0.75);
  expect(contrast(variables["--borderColor-default"]!, page!)).toBeGreaterThan(1.2);
  // Everything else stays as on GitHub.
  expect({ ...variables, "--bgColor-muted": "" }).toEqual({ ...onGitHub(theme(colors)), "--bgColor-muted": "" });
});
