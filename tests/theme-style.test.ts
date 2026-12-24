import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  ensureContrast,
  generateThemeStyles,
  mapThemeColors,
} from "../src/themes/style";
import type { ThemeRecord } from "../src/themes/types";

describe("mapThemeColors", () => {
  it("maps semantic colors and reuses available theme colors for related roles", () => {
    const colors = mapThemeColors({
      "editor.background": "#101820",
      "editor.foreground": "#d9e2ec",
      "textLink.foreground": "#69b7ff",
      "panel.border": "#394957",
    });

    expect(colors["--color-canvas-default"]).toBe("#101820");
    expect(colors["--bgColor-default"]).toBe("#101820");
    expect(colors["--color-canvas-subtle"]).toBe("#101820");
    expect(colors["--color-fg-default"]).toBe("#d9e2ec");
    expect(colors["--color-accent-fg"]).toBe("#69b7ff");
    expect(colors["--borderColor-default"]).toBe("#394957");
  });

  it("leaves missing roles to GitHub while using available theme background fallbacks", () => {
    const colors = mapThemeColors({ "sideBar.background": "#f0f0f0" });

    expect(colors["--color-canvas-default"]).toBe("#f0f0f0");
    expect(colors["--color-canvas-subtle"]).toBe("#f0f0f0");
    expect(colors["--color-fg-default"]).toBeUndefined();
    expect(colors["--color-border-default"]).toBeUndefined();
  });

  it("does not override GitHub's native color scheme when the theme has no background", () => {
    const css = generateThemeStyles(createTheme({ "textLink.foreground": "#0055aa" }));

    expect(css).not.toContain("color-scheme:");
  });

  it("adjusts low-contrast mapped and token foregrounds to WCAG AA", () => {
    const colors = mapThemeColors({
      "editor.background": "#777777",
      "editor.foreground": "#888888",
    });

    expect(contrastRatio(colors["--color-fg-default"], colors["--color-canvas-default"])).toBeGreaterThanOrEqual(4.5);

    const css = generateThemeStyles(createTheme({
      "editor.background": "#ffffff",
      "editor.foreground": "#111111",
    }, [{
      scope: "keyword",
      settings: { foreground: "#eeeeee" },
    }]));
    const tokenForeground = /\.pl-k, \.pl-kos \{\s+color: (#[\da-f]+);/i.exec(css)?.[1];

    expect(tokenForeground).toBeDefined();
    expect(contrastRatio(tokenForeground!, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("contrast adjustment", () => {
  it("meets normal-text and large-text contrast thresholds", () => {
    const normal = ensureContrast("#777777", "#ffffff", 4.5);
    const large = ensureContrast("#777777", "#ffffff", 3);

    expect(contrastRatio(normal, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(large, "#ffffff")).toBeGreaterThanOrEqual(3);
  });

  it("accepts computed RGB fallbacks and composites transparent theme colors", () => {
    const colors = mapThemeColors(
      { "editor.background": "#00000080", "editor.foreground": "#ffffff" },
      { canvasBackground: "rgb(255, 255, 255)" },
    );

    expect(colors["--color-canvas-default"]).toBe("#7f7f7f");
    expect(contrastRatio(colors["--color-fg-default"], colors["--color-canvas-default"])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("generateThemeStyles", () => {
  it("maps token rules to fixed GitHub syntax selectors without using theme scopes as CSS", () => {
    const css = generateThemeStyles(createTheme({
      "editor.background": "#1e1e1e",
      "editor.foreground": "#d4d4d4",
    }, [{
      scope: "keyword.control",
      settings: { foreground: "#569cd6", fontStyle: "bold italic" },
    }, {
      scope: "comment",
      settings: { foreground: "#6a9955" },
    }]));

    expect(css).toContain(".pl-k, .pl-kos");
    expect(css).toContain("font-weight: bold;");
    expect(css).toContain("font-style: italic;");
    expect(css).toContain(".pl-c, .pl-c1");
    expect(css).not.toContain("keyword.control");
  });
});

function createTheme(
  colors: Record<string, string>,
  tokenRules: ThemeRecord["tokenRules"] = [],
): ThemeRecord {
  return { id: "test", name: "Test", colors, tokenRules };
}
