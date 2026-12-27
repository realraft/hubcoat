import { describe, expect, test } from "vitest";
import { syntaxStyles } from "../../src/theme/github";
import { buildPalette } from "../../src/theme/palette";
import { findTokenStyle } from "../../src/theme/syntax";
import { fixtureTheme, makeTheme } from "./helpers";

const rule = (scope: string, foreground?: string, fontStyle?: string) => ({ scopes: scope.split(","), foreground, fontStyle });

describe("findTokenStyle", () => {
  test("prefers the more specific rule, wherever it is", () => {
    const rules = [rule("keyword.control", "#111111"), rule("keyword", "#222222")];
    expect(findTokenStyle(rules, ["keyword.control"]).foreground).toBe("#111111");
    expect(findTokenStyle(rules, ["keyword.operator"]).foreground).toBe("#222222");
  });

  test("prefers the later rule between equals", () => {
    expect(findTokenStyle([rule("string", "#111111"), rule("string", "#222222")], ["string.quoted"]).foreground).toBe("#222222");
  });

  test("looks up color and font style separately", () => {
    const rules = [rule("comment", "#111111", "bold"), rule("comment.line", undefined, "italic")];
    expect(findTokenStyle(rules, ["comment.line"])).toEqual({ foreground: "#111111", fontStyle: "italic" });
  });

  test("ignores partial words, longer selectors and selectors that need a parent", () => {
    const rules = [rule("comm", "#111111"), rule("comment.line.special", "#222222"), rule("source.js comment", "#333333")];
    expect(findTokenStyle(rules, ["comment.line"])).toEqual({});
  });

  test("moves on to the next scope when the first has no color", () => {
    expect(findTokenStyle([rule("a", undefined, "bold"), rule("b", "#111111")], ["a", "b"])).toEqual({ foreground: "#111111" });
  });

  test("keeps the first font style when none of the scopes has a color", () => {
    const rules = [rule("b", undefined, "italic"), rule("c", undefined, "bold")];
    expect(findTokenStyle(rules, ["a", "b", "c"])).toEqual({ fontStyle: "italic" });
  });

  test("reads a scope with very many spaces quickly", () => {
    expect(findTokenStyle([rule(`comment${" ".repeat(200_000)}x`, "#111111")], ["comment"])).toEqual({});
  });
});

describe("GitHub syntax colors", () => {
  test("a comment without a color of its own is still in italics", () => {
    const { variables, fontRules } = syntaxStyles([rule("comment", undefined, "italic")], buildPalette(makeTheme({ "editor.background": "#ffffff" })));
    expect(fontRules).toEqual([{ selectors: [".pl-c"], declarations: { "font-style": "italic" } }]);
    expect(variables["--prettylights-syntax-comment"]).toBeDefined();
  });

  test.each([
    ["catppuccin", "Catppuccin Latte", { comment: "#7c7f93", keyword: "#8839ef", string: "#40a02b", entity: "#1e66f5", variable: "#e64553", constant: "#fe640b" }],
    ["dracula", "Dracula Theme", { comment: "#6272a4", keyword: "#ff79c6", string: "#f1fa8c", entity: "#50fa7b", variable: "#ffb86c", constant: "#bd93f9" }],
  ] as const)("%s: %s matches the theme file", async (name, label, expected) => {
    const theme = await fixtureTheme(name, label);
    const { variables } = syntaxStyles(theme.tokenRules, buildPalette(theme));
    for (const [category, color] of Object.entries(expected)) {
      expect(variables[`--prettylights-syntax-${category}`], category).toBe(color);
    }
  });

  test("keeps italic comments and low-contrast colors as they are", () => {
    const palette = buildPalette(makeTheme({ "editor.background": "#ffffff" }));
    const { variables, fontRules } = syntaxStyles([rule("comment", "#eeeeee", "italic")], palette);
    expect(variables["--prettylights-syntax-comment"]).toBe("#eeeeee");
    expect(fontRules).toEqual([{ selectors: [".pl-c"], declarations: { "font-style": "italic" } }]);
  });

  test("combines underline and strikethrough", () => {
    const palette = buildPalette(makeTheme({}));
    const { fontRules } = syntaxStyles([rule("comment", "#111111", "underline strikethrough")], palette);
    expect(fontRules[0]!.declarations).toEqual({ "text-decoration-line": "underline line-through" });
  });
});
