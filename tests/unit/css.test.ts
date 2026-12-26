import { expect, test } from "vitest";
import { buildCss } from "../../src/theme/css";
import { NO_FONT } from "../../src/theme/font";
import { importFile } from "../../src/theme/import";
import { fixture, jsonFile } from "./helpers";

const themes = [
  ...(await importFile(fixture("catppuccin"))).imported,
  ...(await importFile(fixture("dracula"))).imported,
].map(({ theme }) => theme);

/** Leaves out GitHub's own values, which are the same for every theme. */
const withoutDefaults = (css: string) => css.replace(/^:where\([^{]*\{[^}]*\}\n/, "");

test.each(themes.map((theme) => [theme.name, theme] as const))("%s matches its snapshot", async (name, theme) => {
  await expect(withoutDefaults(buildCss(theme))).toMatchFileSnapshot(`snapshots/${name.normalize("NFD").replace(/[^\w ]/g, "").replaceAll(" ", "-")}.css`);
});

test("contains only validated colors and fixed text", async () => {
  const evil = "#fff;} body { background: url(https://example.com) } /*";
  const { imported } = await importFile(
    jsonFile({
      name: evil,
      colors: { "editor.background": "#ffffff", "sideBar.background": evil, [evil]: "#000000" },
      tokenColors: [{ scope: ["comment", evil], settings: { foreground: "#123456", fontStyle: `italic ${evil}` } }],
    }),
  );
  const value = /^(#[\da-f]{6}([\da-f]{2})?|var\(--hubcoat-button-fgColor, #[\da-f]{6}\)|none|inherit|light|dark|italic|bold|underline|line-through|underline line-through|(var\(--borderWidth-default\) solid |var\(--focus-outline-width\) solid )?var\(--[\w-]+\))$/;
  for (const theme of [imported[0]!.theme, ...themes]) {
    // A font that cannot be a name is left out, even if it was saved somehow.
    expect(buildCss(theme, { ...NO_FONT, family: evil })).toBe(buildCss(theme));
    const css = buildCss(theme, { ...NO_FONT, family: "Hack Nerd Font Mono" });
    expect(css).not.toMatch(/url|example|\/\*|@/);
    const declarations = withoutDefaults(css).split("\n").filter((line) => line.startsWith("  "));
    expect(declarations.length).toBeGreaterThan(150);
    const fonts = declarations.splice(-6);
    const list = '"Hack Nerd Font Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
    const rule = [
      `  --fontStack-monospace: ${list} !important;`,
      `  font-family: ${list} !important;`,
      "  font-variant-ligatures: none !important;",
    ];
    // Once for code and once for logs.
    expect(fonts).toEqual([...rule, ...rule]);
    for (const line of declarations) {
      const [, content] = /^  [\w-]+: (.+) !important;$/.exec(line) ?? [];
      expect(content, line).toMatch(value);
    }
  }
});
