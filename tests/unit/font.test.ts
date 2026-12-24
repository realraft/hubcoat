import { expect, test } from "vitest";
import { buildCss } from "../../src/theme/css";
import { type FontSettings, fontNames } from "../../src/theme/font";
import { fixtureTheme } from "./helpers";

const HACK = "Hack Nerd Font Mono";
const settings = (change: Partial<FontSettings> = {}): FontSettings => ({ family: HACK, inline: false, ligatures: false, ...change });

test.each([
  [HACK, [HACK]],
  ["  Cascadia Code ", ["Cascadia Code"]],
  ["'JetBrains Mono', Consolas, monospace", ["JetBrains Mono", "Consolas", "monospace"]],
  [`"Fira Code",'M+ 1m', Input_Mono-1.0,`, ["Fira Code", "M+ 1m", "Input_Mono-1.0"]],
  ["ＭＳ ゴシック, हिन्दी", ["ＭＳ ゴシック", "हिन्दी"]],
  ["", []],
  [" , '' ", []],
])("reads the names in %j", (text, names) => {
  expect(fontNames(text)).toEqual(names);
});

test.each([
  "Hack; color: red", "Hack} body {", "url(https://example.com)", "Hack\\", "\\22", `Hack"`, `"Hack`, "'Hack\"",
  "Hack\nMono", "Hack\u0000", "<b>", "@import", "/* Hack */", "Hack: Mono", "a".repeat(101), Array(11).fill("Hack").join(),
])("refuses %j", (text) => {
  expect(fontNames(text)).toBeNull();
  expect(buildCss(null, settings({ family: text }))).toBe("");
});

test("is limited to code, and turns ligatures off", () => {
  const css = buildCss(null, settings());
  expect(css.match(/\{/g)).toHaveLength(1);
  expect(css).toContain(":root .react-code-text, ");
  expect(css).toContain(`  font-family: "${HACK}", ui-monospace, `);
  expect(css).toContain(`  --fontStack-monospace: "${HACK}", ui-monospace, `);
  expect(css).toContain("  font-variant-ligatures: none !important;");
  expect(css).not.toMatch(/code, tt|h1 code/);
});

test("follows the settings for inline code and ligatures", () => {
  expect(buildCss(null, settings({ inline: true }))).toContain(":root .markdown-body :is(code, tt, samp):not(.commit-link *)");
  const both = buildCss(null, settings({ inline: true, ligatures: true }));
  expect(both).toContain("h1 code");
  expect(both).not.toContain("ligatures");
});

test("does nothing without a name, whatever the other settings", () => {
  expect(buildCss(null, { family: "", inline: true, ligatures: true })).toBe("");
});

test("is added to a theme without changing it", async () => {
  const theme = await fixtureTheme("dracula", "Dracula Theme");
  expect(buildCss(theme, settings())).toBe(`${buildCss(theme)}\n${buildCss(null, settings())}`);
});

test("writes the browser's own font without quotes", () => {
  expect(buildCss(null, settings({ family: "Hack, monospace" }))).toContain('font-family: "Hack", monospace, ui-monospace');
});
