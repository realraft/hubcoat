import { expect, test } from "vitest";
import { buildCss } from "../../src/theme/css";
import { importFile } from "../../src/theme/import";
import { fixture, jsonFile } from "./helpers";

const themes = [
  ...(await importFile(fixture("catppuccin"))).imported,
  ...(await importFile(fixture("dracula"))).imported,
].map(({ theme }) => theme);

test.each(themes.map((theme) => [theme.name, theme] as const))("%s matches its snapshot", async (name, theme) => {
  await expect(buildCss(theme)).toMatchFileSnapshot(`snapshots/${name.normalize("NFD").replace(/[^\w ]/g, "").replaceAll(" ", "-")}.css`);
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
  const value = /^(#[\da-f]{6}([\da-f]{2})?|none|light|dark|italic|bold|underline|line-through|underline line-through|var\(--control-fgColor-rest\))$/;
  for (const theme of [imported[0]!.theme, ...themes]) {
    const css = buildCss(theme);
    expect(css).not.toMatch(/url|example|\/\*|@/);
    const declarations = css.split("\n").filter((line) => line.startsWith("  "));
    expect(declarations.length).toBeGreaterThan(150);
    for (const line of declarations) {
      const [, content] = /^  [\w-]+: (.+) !important;$/.exec(line) ?? [];
      expect(content, line).toMatch(value);
    }
  }
});
