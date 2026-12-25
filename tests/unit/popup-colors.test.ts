import { expect, test } from "vitest";
import { POPUP_VARIABLES, popupVariables } from "../../src/popup/colors";
import { buildCss } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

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

test("is complete for a theme with only two colors", () => {
  const theme = makeTheme({ "editor.background": "#fdf6e3", "editor.foreground": "#586e75" });
  expect(popupVariables(theme)).toEqual(onGitHub(theme));
});
