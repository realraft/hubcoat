import { describe, expect, test } from "vitest";
import { contrast, flatten, hueDistance } from "../../src/theme/color";
import { pageVariables, headerVariables, sideBarVariables, syntaxStyles } from "../../src/theme/github";
import { buildPalette } from "../../src/theme/palette";
import { fixtureTheme, makeTheme } from "./helpers";

describe("areas", () => {
  test.each([
    ["catppuccin", "Catppuccin Latte"],
    ["catppuccin", "Catppuccin Mocha"],
    ["dracula", "Dracula Theme"],
  ] as const)("the red text of dangerous buttons is readable: %s, %s", async (file, name) => {
    const variables = pageVariables(buildPalette(await fixtureTheme(file, name)));
    expect(contrast(variables["--button-danger-fgColor-rest"]!, variables["--button-danger-bgColor-rest"]!)).toBeGreaterThan(4);
  });

  test.each([
    ["catppuccin", "Catppuccin Latte", "#40a02b"],
    ["catppuccin", "Catppuccin Mocha", "#a6e3a1"],
    ["dracula", "Dracula Theme", "#50fa7b"],
  ] as const)("the contribution graph rises evenly to the theme's green: %s, %s", async (file, name, green) => {
    const palette = buildPalette(await fixtureTheme(file, name));
    const variables = pageVariables(palette);
    const shades = [0, 1, 2, 3, 4].map((level) => variables[`--contribution-default-bgColor-${level}`]!);
    expect(shades[4]).toBe(green);
    for (const [index, shade] of shades.slice(1).entries()) {
      expect(contrast(shade, palette.page)).toBeGreaterThan(contrast(shades[index]!, palette.page) * 1.1);
    }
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
      "--fgColor-accent": "#1b5cdc",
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
    const p = buildPalette(makeTheme({ "editor.background": background, "editor.foreground": foreground }, type));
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
    (type, page, text) => expect(buildPalette(makeTheme({}, type))).toMatchObject({ page, text }),
  );

  test("invisible colors count as missing", () => {
    const p = buildPalette(makeTheme({ "editor.background": "#ffffff", "panel.border": "#00000000", "sideBar.border": "#c0c8d0" }));
    expect(p.border).toBe("#c0c8d0");
  });

  test("accent-colored borders are passed over, except in high-contrast themes", () => {
    const colors = { "editor.background": "#282a36", "panel.border": "#bd93f9" };
    expect(contrast(buildPalette(makeTheme(colors, "dark")).border, "#282a36")).toBeLessThan(2);
    expect(buildPalette(makeTheme({ ...colors, contrastBorder: "#6fc3df" }, "dark")).border).toBe("#6fc3df");
  });

  test("transparent surfaces are flattened onto the page", () => {
    const p = buildPalette(makeTheme({ "editor.background": "#ffffff", "editorWidget.background": "#00000020" }));
    expect(p.overlay).toBe("#dfdfdf");
  });

  test("a color for menus that the page's text cannot be read on is passed over", () => {
    const colors = { "editor.background": "#ffffff", "editor.foreground": "#333333", "editorWidget.background": "#202020" };
    expect(buildPalette(makeTheme({ ...colors, "menu.background": "#eeeeee" })).overlay).toBe("#eeeeee");
    expect(contrast(buildPalette(makeTheme(colors)).overlay, "#ffffff")).toBeLessThan(1.2);
  });
});

describe("buttons and statuses", () => {
  test("the primary button uses the theme's green, not its faint button color", () => {
    const p = buildPalette(makeTheme({ "editor.background": "#f8efe7", "button.background": "#ded5d0", "terminal.ansiGreen": "#218871" }));
    const variables = pageVariables(p);
    expect(variables["--button-primary-bgColor-rest"]).toBe("#218871");
    expect(contrast(variables["--button-primary-bgColor-rest"]!, p.page)).toBeGreaterThan(3);
  });

  test.each([["#218871"], ["#40a02b"], ["#50fa7b"], ["#0b5b20"]])("button text on %s is the more readable of black and white", (green) => {
    const variables = pageVariables(buildPalette(makeTheme({ "editor.background": "#ffffff", "terminal.ansiGreen": green })));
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
      for (const [role, color] of [["success", p.green], ["danger", p.red], ["done", p.purple]] as const) {
        const fill = variables[`--bgColor-${role}-emphasis`]!;
        if (contrast(p.onStatus, color) >= 4.5) expect(fill).toBe(color);
        else expect(hueDistance(fill, color)).toBeLessThan(5);
      }
      for (const [role, color] of [["success", p.green], ["danger", p.red], ["done", p.purple], ["attention", p.yellow]] as const) {
        const text = variables[`--fgColor-${role}`]!;
        expect(contrast(text, p.page)).toBeGreaterThanOrEqual(4.5);
        if (contrast(color, p.page) >= 4.5 && contrast(color, p.side) >= 4.5) expect(text).toBe(color);
        else expect(hueDistance(text, color)).toBeLessThan(5);
      }
      for (const role of ["success", "danger", "done", "attention", "accent", "neutral"]) {
        expect(contrast(p.onStatus, variables[`--bgColor-${role}-emphasis`]!)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p.onStatus, variables["--bgColor-emphasis"]!)).toBeGreaterThan(4.5);
    },
  );
});

describe("colors that cannot be seen or read on GitHub", () => {
  const NORD = {
    "editor.background": "#2e3440", "editor.foreground": "#d8dee9", "sideBar.background": "#2e3440", focusBorder: "#3b4252",
    "textLink.foreground": "#88c0d0", "terminal.ansiGreen": "#a3be8c", "terminal.ansiRed": "#bf616a",
    "diffEditor.insertedTextBackground": "#81a1c133", "diffEditor.removedTextBackground": "#bf616a4d",
  };

  test("faint secondary text is strengthened, but code and the fallback for comments are not", () => {
    const p = buildPalette(makeTheme({ "editor.background": "#1a1b26", "editor.foreground": "#a9b1d6", descriptionForeground: "#515670" }, "dark"));
    const muted = pageVariables(p)["--fgColor-muted"]!;
    expect(contrast(muted, p.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(muted, p.page)).toBeLessThan(5.2);
    expect(syntaxStyles([], p).variables["--prettylights-syntax-comment"]).toBe("#515670");
  });

  test("secondary text stays fainter than page text that is faint itself", () => {
    const p = buildPalette(makeTheme({ "editor.background": "#fdf6e3", "editor.foreground": "#657b83" }));
    const muted = pageVariables(p)["--fgColor-muted"]!;
    expect(contrast(muted, p.page)).toBeGreaterThan(contrast(p.mutedText, p.page));
    expect(contrast(p.text, p.page) - contrast(muted, p.page)).toBeGreaterThan(0.3);
  });

  test("the link color stands in for a focus and a tab that look like the page, but not for faint ones", () => {
    expect(buildPalette(makeTheme(NORD, "dark"))).toMatchObject({ focus: "#88c0d0", activeTab: "#88c0d0" });
    expect(buildPalette(makeTheme({ ...NORD, focusBorder: "#6272a4", "tab.activeBorder": "#7a6a90" }, "dark"))).toMatchObject({ focus: "#6272a4", activeTab: "#7a6a90" });
  });

  test("boxes differ from the page even if the side bar does not, which keeps its color", () => {
    const p = buildPalette(makeTheme(NORD, "dark"));
    expect(pageVariables(p)["--bgColor-muted"]).not.toBe(p.page);
    expect(contrast(pageVariables(p)["--bgColor-muted"]!, p.page)).toBeLessThan(1.2);
    expect(sideBarVariables(p)["--bgColor-default"]).toBe(p.page);
  });

  test("the text of a button is one that can be read, and the theme's own if it can be", () => {
    const button = { "editor.background": "#e6e7ed", "editor.foreground": "#343b59", "button.secondaryBackground": "#707280" };
    const text = (own: Record<string, string>) => buildPalette(makeTheme({ ...button, ...own })).controlText;
    expect(contrast(text({}), "#707280")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(text({ "button.secondaryForeground": "#343b59" }), "#707280")).toBeGreaterThanOrEqual(4.5);
    expect(text({ "button.secondaryForeground": "#fffdf5" })).toBe("#fffdf5");
  });

  test("lines are tinted green and red if the color for added words is neither", () => {
    const p = buildPalette(makeTheme(NORD, "dark"));
    expect(p.addedLine).toBe(flatten("#a3be8c26", p.page));
    expect(p.removedLine).toBe(flatten("#bf616a4d", p.page));
  });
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
    const p = buildPalette(makeTheme({ "editor.background": "#f8efe7", "editor.foreground": "#2c232e", ...colors }));
    expect(new Set([p.page, p.addedLine, p.addedWord, p.removedLine, p.removedWord]).size).toBe(5);
    for (const background of [p.addedLine, p.addedWord, p.removedLine, p.removedWord]) {
      expect(contrast(p.text, background)).toBeGreaterThan(4.5);
    }
  });
});
