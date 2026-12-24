import { describe, expect, test } from "vitest";
import { contrast, flatten } from "../../src/theme/color";
import { pageVariables, headerVariables, sideBarVariables } from "../../src/theme/github";
import { buildPalette } from "../../src/theme/palette";
import type { Theme } from "../../src/theme/types";
import { fixtureTheme } from "./helpers";

function theme(colors: Record<string, string>, type: Theme["type"] = "light"): Theme {
  return { id: "t", name: "T", type, colors, tokenRules: [] };
}

describe("areas", () => {
  test.each([
    ["catppuccin", "Catppuccin Latte"],
    ["catppuccin", "Catppuccin Mocha"],
    ["dracula", "Dracula Theme"],
  ] as const)("the red text of dangerous buttons is readable: %s, %s", async (file, name) => {
    const variables = pageVariables(buildPalette(await fixtureTheme(file, name)));
    expect(contrast(variables["--button-danger-fgColor-rest"]!, variables["--button-danger-bgColor-rest"]!)).toBeGreaterThan(4);
  });

  test("Latte uses its editor, title bar, side bar, widget, input and link colors", async () => {
    const palette = buildPalette(await fixtureTheme("catppuccin", "Catppuccin Latte"));
    expect(palette).toMatchObject({
      page: "#eff1f5",
      text: "#4c4f69",
      header: "#dce0e8",
      side: "#e6e9ef",
      overlay: "#e6e9ef",
      input: "#ccd0da",
      link: "#1e66f5",
      focus: "#8839ef",
      border: "#acb0be",
      control: "#acb0be",
      green: "#40a02b",
      red: "#d20f39",
      purple: "#ea76cb",
    });
    expect(palette.mutedText).not.toBe(palette.text);
  });

  test("Dracula uses its own colors and fills in the rest", async () => {
    const palette = buildPalette(await fixtureTheme("dracula", "Dracula Theme"));
    expect(palette).toMatchObject({
      page: "#282a36",
      text: "#f8f8f2",
      header: "#21222c",
      side: "#21222c",
      headerText: "#f8f8f2",
      sideText: "#f8f8f2",
      green: "#50fa7b",
      red: "#ff5555",
      purple: "#ff79c6",
    });
  });

  test("reach the GitHub variables for the page, header and file tree", async () => {
    const palette = buildPalette(await fixtureTheme("catppuccin", "Catppuccin Latte"));
    expect(pageVariables(palette)).toMatchObject({
      "--bgColor-default": "#eff1f5",
      "--bgColor-inset": "#eff1f5",
      "--bgColor-muted": "#e6e9ef",
      "--fgColor-default": "#4c4f69",
      "--overlay-bgColor": "#e6e9ef",
      "--fgColor-accent": "#1e66f5",
      "--borderColor-accent-emphasis": "#8839ef",
    });
    expect(headerVariables(palette)).toMatchObject({ "--bgColor-default": "#dce0e8", "--fgColor-default": "#4c4f69" });
    expect(sideBarVariables(palette)).toMatchObject({ "--bgColor-default": "#e6e9ef", "--fgColor-default": "#4c4f69" });
  });
});

describe("missing colors", () => {
  test.each([
    ["light", "#fdf6e3", "#586e75"],
    ["dark", "#101820", "#d0d8e0"],
  ] as const)("a %s theme with two colors stays readable and consistent", (type, background, foreground) => {
    const p = buildPalette(theme({ "editor.background": background, "editor.foreground": foreground }, type));
    const surfaces: [string, string][] = [
      [p.text, p.page], [p.sideText, p.side], [p.headerText, p.header],
      [p.text, p.overlay], [p.inputText, p.input], [p.controlText, p.control],
    ];
    for (const [text, surface] of surfaces) {
      expect(text).toBe(foreground);
      expect(contrast(text, surface)).toBeGreaterThan(4);
      expect(contrast(surface, p.page)).toBeLessThan(1.5);
    }
    for (const value of Object.values(pageVariables(p))) expect(value).toMatch(/^(#[\da-f]{6}([\da-f]{2})?|none)$/);
  });

  test.each([["light", "#ffffff", "#333333"], ["dark", "#1e1e1e", "#cccccc"]] as const)(
    "a %s theme without interface colors uses VS Code's defaults",
    (type, page, text) => expect(buildPalette(theme({}, type))).toMatchObject({ page, text }),
  );

  test("invisible colors count as missing", () => {
    const p = buildPalette(theme({ "editor.background": "#ffffff", "panel.border": "#00000000", "sideBar.border": "#c0c8d0" }));
    expect(p.border).toBe("#c0c8d0");
  });

  test("accent-colored borders are passed over, except in high-contrast themes", () => {
    const colors = { "editor.background": "#282a36", "panel.border": "#bd93f9" };
    expect(contrast(buildPalette(theme(colors, "dark")).border, "#282a36")).toBeLessThan(2);
    expect(buildPalette(theme({ ...colors, contrastBorder: "#6fc3df" }, "dark")).border).toBe("#6fc3df");
  });

  test("transparent surfaces are flattened onto the page", () => {
    const p = buildPalette(theme({ "editor.background": "#ffffff", "editorWidget.background": "#00000080" }));
    expect(p.overlay).toBe("#7f7f7f");
  });
});

describe("buttons and statuses", () => {
  test("the primary button uses the theme's green, not its faint button color", () => {
    const p = buildPalette(theme({ "editor.background": "#f8efe7", "button.background": "#ded5d0", "terminal.ansiGreen": "#218871" }));
    const variables = pageVariables(p);
    expect(variables["--button-primary-bgColor-rest"]).toBe("#218871");
    expect(contrast(variables["--button-primary-bgColor-rest"]!, p.page)).toBeGreaterThan(3);
  });

  test.each([["#218871"], ["#40a02b"], ["#50fa7b"], ["#0b5b20"]])("button text on %s is the more readable of black and white", (green) => {
    const variables = pageVariables(buildPalette(theme({ "editor.background": "#ffffff", "terminal.ansiGreen": green })));
    const text = variables["--button-primary-fgColor-rest"]!;
    const other = text === "#000000" ? "#ffffff" : "#000000";
    expect(["#000000", "#ffffff"]).toContain(text);
    expect(contrast(text, green)).toBeGreaterThan(contrast(other, green));
    expect(contrast(text, variables["--button-primary-bgColor-hover"]!)).toBeGreaterThanOrEqual(contrast(text, green));
  });

  test.each([["catppuccin", "Catppuccin Latte"], ["catppuccin", "Catppuccin Mocha"], ["dracula", "Dracula Theme"]] as const)(
    "%s: %s has distinct, readable statuses",
    async (name, label) => {
      const p = buildPalette(await fixtureTheme(name, label));
      const variables = pageVariables(p);
      expect(variables).toMatchObject({
        "--bgColor-success-emphasis": p.green, "--fgColor-success": p.green,
        "--bgColor-danger-emphasis": p.red, "--fgColor-danger": p.red,
        "--bgColor-done-emphasis": p.purple, "--fgColor-done": p.purple,
      });
      for (const role of ["success", "danger", "done", "attention", "accent", "neutral"]) {
        expect(contrast(p.onStatus, variables[`--bgColor-${role}-emphasis`]!)).toBeGreaterThan(3);
      }
      expect(contrast(p.onStatus, variables["--bgColor-emphasis"]!)).toBeGreaterThan(4.5);
    },
  );
});

describe("diffs", () => {
  test("use the theme's line and word colors", async () => {
    const latte = await fixtureTheme("catppuccin", "Catppuccin Latte");
    expect(buildPalette(latte).addedLine).toBe(flatten("#40a02b26", "#eff1f5"));
  });

  test.each([
    [{}],
    [{ "diffEditor.insertedTextBackground": "#21887119", "diffEditor.removedTextBackground": "#ce477019" }],
  ])("stay distinguishable with %j", (colors) => {
    const p = buildPalette(theme({ "editor.background": "#f8efe7", "editor.foreground": "#2c232e", ...colors }));
    expect(new Set([p.page, p.addedLine, p.addedWord, p.removedLine, p.removedWord]).size).toBe(5);
    for (const background of [p.addedLine, p.addedWord, p.removedLine, p.removedWord]) {
      expect(contrast(p.text, background)).toBeGreaterThan(4.5);
    }
  });
});
