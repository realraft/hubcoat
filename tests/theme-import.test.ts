import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { importThemeJson, importVsix, ThemeImportError } from "../src/themes/import";

describe("importThemeJson", () => {
  it("normalizes a VS Code JSONC theme and retains colors and token rules", () => {
    const theme = importThemeJson(`{
      // Theme metadata may use VS Code's JSONC syntax.
      "name": "Ocean",
      "colors": { "editor.background": "#112233", },
      "tokenColors": [
        { "scope": ["keyword", "storage"], "settings": { "foreground": "#abc", "fontStyle": "bold italic" } }
      ]
    }`);

    expect(theme.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(theme.name).toBe("Ocean");
    expect(theme.colors["editor.background"]).toBe("#112233");
    expect(theme.tokenRules).toEqual([
      {
        scope: ["keyword", "storage"],
        settings: { foreground: "#abc", fontStyle: "bold italic" },
      },
    ]);
  });

  it.each([
    ["invalid JSONC", "{ name: 'broken' }"],
    ["non-theme JSON", '{"version": 1}'],
    ["invalid color values", '{"name":"Bad","colors":{"editor.background":"red"}}'],
    ["invalid token rules", '{"name":"Bad","tokenColors":[{"settings":{"foreground":"blue"}}]}'],
  ])("rejects %s without returning a partial theme", (_label, input) => {
    expect(() => importThemeJson(input)).toThrow(ThemeImportError);
  });
});

describe("importVsix", () => {
  it("imports multiple declared themes and reports unusable contributions", async () => {
    const bytes = await createVsix([
      { label: "Ocean", path: "./themes/ocean.json" },
      { label: "Broken", path: "./themes/broken.json" },
      { label: "Forest", path: "./themes/forest.json" },
    ], {
      "themes/ocean.json": '{"colors":{"editor.background":"#112233"}}',
      "themes/broken.json": '{"name":"Broken","colors":{"editor.background":"red"}}',
      "themes/forest.json": '{"name":"Forest","tokenColors":[{"scope":"comment","settings":{"foreground":"#789"}}]}',
    });

    const result = await importVsix(bytes);

    expect(result.themes.map((theme) => theme.name)).toEqual(["Ocean", "Forest"]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("Theme contribution 2");
  });

  it("rejects malformed archives and packages with no usable themes", async () => {
    await expect(importVsix(new Uint8Array([0, 1, 2]))).rejects.toThrow(ThemeImportError);

    const bytes = await createVsix(
      [{ label: "Unsafe", path: "../outside.json" }],
      {},
    );
    await expect(importVsix(bytes)).rejects.toThrow(/no usable color themes/i);
  });

  it("rejects unsafe archive entry names", async () => {
    const zip = new JSZip();
    zip.file("extension/package.json", JSON.stringify({ contributes: { themes: [] } }));
    zip.file("extension/../../outside.json", '{"name":"Outside","colors":{"x":"#fff"}}');

    await expect(importVsix(await zip.generateAsync({ type: "uint8array" }))).rejects.toThrow(
      /unsafe path/i,
    );
  });
});

async function createVsix(
  contributions: { label?: string; path: string }[],
  themeFiles: Record<string, string>,
): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    "extension/package.json",
    JSON.stringify({ contributes: { themes: contributions } }),
  );

  for (const [path, contents] of Object.entries(themeFiles)) {
    zip.file(`extension/${path}`, contents);
  }

  return zip.generateAsync({ type: "uint8array" });
}
