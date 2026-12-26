import { expect, test } from "vitest";
import { buildCss } from "../../src/theme/css";
import { type FontSettings, isFontName } from "../../src/theme/font";
import { fixtureTheme } from "./helpers";

const HACK = "Hack Nerd Font Mono";
const settings = (change: Partial<FontSettings> = {}): FontSettings => ({ family: HACK, inline: false, ligatures: false, ...change });

test.each([HACK, "JetBrains Mono", "M+ 1m", "Input_Mono-1.0", "ＭＳ ゴシック", "हिन्दी"])("accepts %j", (name) => {
  expect(isFontName(name)).toBe(true);
  expect(buildCss(null, settings({ family: name }))).toContain(`font-family: "${name}", ui-monospace`);
});

test.each([
  "", "Hack; color: red", "Hack} body {", "url(https://example.com)", "Hack\\", "\\22", `Hack"`, `"Hack"`, "'Hack'", "Hack, Consolas",
  "Hack\nMono", "Hack\u0000", "<b>", "@import", "/* Hack */", "Hack: Mono", "a".repeat(101),
])("refuses %j", (name) => {
  expect(isFontName(name)).toBe(false);
  expect(buildCss(null, settings({ family: name }))).toBe("");
});

test("is limited to code, and turns ligatures off", () => {
  const css = buildCss(null, settings());
  expect(css.match(/\{/g)).toHaveLength(2);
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
  const [code, logs] = both.split("}");
  expect(code).not.toContain("ligatures");
  expect(logs).toContain(`:root .CheckStep-line {\n  --fontStack-monospace: "${HACK}", `);
  expect(logs).toContain("  font-variant-ligatures: none !important;");
  expect(both).toContain("  text-rendering: auto !important;");
});

test("does nothing without a name, whatever the other settings", () => {
  expect(buildCss(null, { family: "", inline: true, ligatures: true })).toBe("");
});

test("is added to a theme without changing it", async () => {
  const theme = await fixtureTheme("dracula", "Dracula Theme");
  expect(buildCss(theme, settings())).toBe(`${buildCss(theme)}\n${buildCss(null, settings())}`);
});
