import { expect, test } from "vitest";
import { POPUP_VARIABLES, popupVariables } from "../../src/popup/colors";
import { contrast, flatten } from "../../src/theme/color";
import { buildCss } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

/** What GitHub's pages get, from the page-wide rule at the start of the stylesheet. */
function onGitHub(theme: Theme): Record<string, string> {
  const css = buildCss(theme).split("}")[0]!;
  return Object.fromEntries(POPUP_VARIABLES.map((name) => [name, new RegExp(`^  ${name}: (\\S+) `, "m").exec(css)![1]!]));
}

const SOLARIZED = { "editor.background": "#fdf6e3", "editor.foreground": "#657b83" };
const FAINT = { "editor.background": "#222222", "editor.foreground": "#444444", "textLink.foreground": "#333333", "terminal.ansiRed": "#552222" };

test.each([
  ["catppuccin", "Catppuccin Mocha"],
  ["dracula", "Dracula Theme"],
] as const)("%s: %s is readable, so the popup gets the colors that GitHub gets", async (fixture, label) => {
  const theme = await fixtureTheme(fixture, label);
  expect(popupVariables(theme)).toEqual(onGitHub(theme));
});

test("only the text that is hard to read differs from GitHub", async () => {
  const latte = await fixtureTheme("catppuccin", "Catppuccin Latte");
  const popup = popupVariables(latte);
  const github = onGitHub(latte);
  expect(POPUP_VARIABLES.filter((name) => popup[name] !== github[name])).toEqual(["--fgColor-muted", "--fgColor-accent"]);
});

const themes: [string, () => Theme | Promise<Theme>][] = [
  ["Catppuccin Latte", () => fixtureTheme("catppuccin", "Catppuccin Latte")],
  ["Catppuccin Mocha", () => fixtureTheme("catppuccin", "Catppuccin Mocha")],
  ["Dracula", () => fixtureTheme("dracula", "Dracula Theme")],
  ["a theme with two colors of little contrast", () => makeTheme(SOLARIZED)],
  ["a theme that nobody could read", () => makeTheme(FAINT)],
];

test.each(themes)("all text has enough contrast, and what is in use stands out, with %s", async (_, get) => {
  const variables = popupVariables(await get());
  const page = variables["--bgColor-default"]!;
  const color = (name: string) => flatten(variables[name]!, page);
  for (const [text, ...backgrounds] of [
    ["--fgColor-default", "--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover", "--controlTrack-bgColor-rest", "--controlKnob-bgColor-rest"],
    ["--fgColor-muted", "--bgColor-default", "--bgColor-accent-muted", "--control-transparent-bgColor-hover"],
    ["--fgColor-accent", "--bgColor-default", "--control-transparent-bgColor-hover"],
    ["--fgColor-danger", "--bgColor-default"],
    ["--button-primary-fgColor-rest", "--button-primary-bgColor-rest", "--button-primary-bgColor-hover"],
  ] as const) {
    for (const background of backgrounds) {
      expect(contrast(color(text), color(background)), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  }
  // The icon on a button for removing, and the track around the selected tab.
  expect(contrast(color("--fgColor-danger"), color("--bgColor-danger-muted"))).toBeGreaterThan(3);
  expect(contrast(color("--controlTrack-bgColor-rest"), color("--controlKnob-bgColor-rest"))).toBeGreaterThan(1.02);
});
