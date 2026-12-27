import { describe, expect, test } from "vitest";
import { colorBlindVariables } from "../../src/theme/color-blind";
import { contrast, flatten } from "../../src/theme/color";
import { buttonVariables, headerVariables, inputVariables, logColors, logVariables, pageVariables, sideBarVariables, syntaxStyles } from "../../src/theme/github";
import { buildPalette } from "../../src/theme/palette";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme, makeTheme } from "./helpers";

/** The interface colors that hubcoat reads. A made-up theme can have any color for each. */
const INTERFACE = [
  "sideBar.background", "sideBar.foreground", "titleBar.activeBackground", "titleBar.activeForeground", "editorWidget.background",
  "input.background", "input.foreground", "button.secondaryBackground", "button.secondaryForeground", "descriptionForeground",
  "textLink.foreground", "focusBorder", "terminal.ansiGreen", "terminal.ansiRed", "terminal.ansiMagenta", "terminal.ansiYellow",
];
const TERMINAL = ["Black", "Blue", "Cyan", "White", "BrightBlack", "BrightRed", "BrightGreen", "BrightYellow", "BrightBlue", "BrightMagenta", "BrightCyan", "BrightWhite"].map((name) => `terminal.ansi${name}`);
const DIFF = ["diffEditor.insertedLineBackground", "diffEditor.insertedTextBackground", "diffEditor.removedLineBackground", "diffEditor.removedTextBackground"];

/** Always the same colors for the same number, so a failure can be repeated. */
function madeUpTheme(seed: number): Theme {
  let state = seed * 7919;
  const color = () => `#${[0, 0, 0].map(() => ((state = (state * 48271 + 11) % 2147483647) % 256).toString(16).padStart(2, "0")).join("")}`;
  let [page, text] = [color(), color()];
  while (contrast(page, text) < 6) [page, text] = [color(), color()];
  // Colors for diffs are drawn over code, so they are transparent.
  const colors = Object.fromEntries([...INTERFACE.map((id) => [id, color()]), ...DIFF.map((id) => [id, `${color()}60`]), ...TERMINAL.map((id) => [id, color()]), ["editor.selectionBackground", color()]]);
  const type = contrast(page, "#000000") > contrast(page, "#ffffff") ? "light" : "dark";
  return makeTheme({ ...colors, "editor.background": page, "editor.foreground": text }, type);
}

const THEMES: [string, () => Theme | Promise<Theme>][] = [
  ...(["Catppuccin Latte", "Catppuccin Frappé", "Catppuccin Macchiato", "Catppuccin Mocha"].map((name) => [name, () => fixtureTheme("catppuccin", name)] as [string, () => Promise<Theme>])),
  ["Dracula Theme", () => fixtureTheme("dracula", "Dracula Theme")],
  ["Dracula Theme Soft", () => fixtureTheme("dracula", "Dracula Theme Soft")],
  ...Array.from({ length: 200 }, (_, seed) => [`made-up theme ${seed + 1}`, () => madeUpTheme(seed + 1)] as [string, () => Theme]),
];
const STATUSES = ["accent", "success", "danger", "done", "attention", "severe", "sponsors"];

describe.each(THEMES)("%s", (_, load) => {
  test("can be read everywhere on GitHub, with its own colors for the page and its code", async () => {
    const theme = await load();
    const p = buildPalette(theme);
    const page = pageVariables(p);
    const expectReadable = (text: string, background: string, minimum = 4.5) =>
      expect(contrast(text, flatten(background, p.page)), `${text} on ${background}`).toBeGreaterThanOrEqual(minimum);

    expect(page["--fgColor-default"]).toBe(p.text);
    expect(syntaxStyles([], p).variables["--prettylights-syntax-variable"]).toBe(p.text);

    for (const surface of ["--bgColor-default", "--bgColor-muted", "--overlay-bgColor"]) {
      for (const name of ["muted", ...STATUSES]) expectReadable(page[`--fgColor-${name}`]!, page[surface]!);
    }
    for (const name of STATUSES) {
      expectReadable(page["--fgColor-onEmphasis"]!, page[`--bgColor-${name}-emphasis`]!);
      for (const text of ["default", "muted", name]) expectReadable(page[`--fgColor-${text}`]!, page[`--bgColor-${name}-muted`]!, 3.8);
    }
    for (const state of ["hover", "active", "selected"]) {
      const row = page[`--control-transparent-bgColor-${state}`]!;
      for (const surface of [p.page, p.box, p.overlay]) expectReadable(page["--fgColor-muted"]!, flatten(row, surface), 3.8);
    }
    for (const part of ["Line", "Num", "Word"]) {
      for (const change of ["addition", "deletion"]) expectReadable(p.text, page[`--diffBlob-${change}${part}-bgColor`]!, 4.4);
    }
    // Files have the selection over their code.
    const selection = page["--selection-bgColor"]!;
    expectReadable(flatten(selection, p.text), selection, 3.1);
    // The active one is also behind the names of opened steps in the logs of Actions.
    for (const state of ["rest", "hover", "active"]) expectReadable(p.text, page[`--control-bgColor-${state}`]!);
    expectReadable(page["--button-default-fgColor-rest"]!, p.page);
    expectReadable(p.controlText, page["--button-default-bgColor-rest"]!);
    const button = buttonVariables(p);
    for (const icon of ["--fgColor-success", "--fgColor-open", "--button-star-iconColor"]) expectReadable(button[icon]!, p.control, 3);
    expectReadable(p.controlText, flatten(button["--bgColor-neutral-muted"]!, p.control));
    for (const surface of ["--bgColor-default", "--bgColor-muted"]) expectReadable(page["--focus-outline-color"]!, page[surface]!, 3);
    for (const area of [p.page, p.box]) expect(contrast(page["--bgColor-inverse"]!, area)).toBeGreaterThan(3);
    for (const name of ["default", "muted"]) expectReadable(inputVariables(p)[`--fgColor-${name}`]!, p.input);
    for (const area of [headerVariables(p), sideBarVariables(p)]) {
      for (const name of ["default", "muted"]) expectReadable(area[`--fgColor-${name}`]!, area["--bgColor-default"]!);
    }
    const logText = Object.values(logVariables(logColors(theme, p), p));
    expect(logText).toHaveLength(17);
    for (const color of logText) expectReadable(color, p.page);
    for (const name of STATUSES) expectReadable(sideBarVariables(p)[`--fgColor-${name}`]!, p.side);
  });

  test("its colors for diffs play no part in GitHub's themes for color blindness", async () => {
    const theme = await load();
    const plain = { ...theme, colors: Object.fromEntries(Object.entries(theme.colors).filter(([id]) => !DIFF.includes(id))) };
    for (const name of ["colorblind", "tritanopia"] as const) {
      const lines = (from: Theme) => {
        const p = buildPalette(from);
        const all = { ...pageVariables(p), ...colorBlindVariables(from, p, name) };
        return Object.entries(all).filter(([id]) => id.startsWith("--diffBlob-"));
      };
      expect(lines(theme)).toEqual(lines(plain));
    }
  });
});
