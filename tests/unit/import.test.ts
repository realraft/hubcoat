import { strToU8, zipSync } from "fflate";
import { describe, expect, test } from "vitest";
import { importFile, MAX_FILE_BYTES, MAX_THEMES } from "../../src/theme/import";
import { fixture, jsonFile, vsix, vsixFile } from "./helpers";

const BACKGROUND = { "editor.background": "#112233" };

describe("standalone files", () => {
  test("accepts comments and trailing commas", async () => {
    const text = `\uFEFF{
      // A comment
      "name": "Sea", "type": "light",
      "colors": { "editor.background": "#ABC", },
      "tokenColors": [{ "scope": "comment, string", "settings": { "foreground": "#123456", "fontStyle": "italic bold" } },],
    }`;
    const { imported, failed } = await importFile(jsonFile(text));
    expect(failed).toEqual([]);
    expect(imported).toEqual([
      {
        theme: {
          id: "file:theme.json:Sea",
          name: "Sea",
          type: "light",
          colors: { "editor.background": "#aabbcc" },
          tokenRules: [{ scopes: ["comment", "string"], foreground: "#123456", fontStyle: "italic bold" }],
        },
        skipped: 0,
        notes: [],
      },
    ]);
  });

  test("falls back to the file name", async () => {
    const { imported } = await importFile(jsonFile({ colors: BACKGROUND }, "My Theme.JSON"));
    expect(imported[0]!.theme.name).toBe("My Theme");
  });

  test("a file that was downloaded again has the same id, unless only its name tells the themes apart", async () => {
    const id = async (name: string | undefined, fileName: string) => (await importFile(jsonFile({ name, colors: BACKGROUND }, fileName))).imported[0]!.theme.id;
    expect(await id("Copper", "copper (1).json")).toBe(await id("Copper", "copper.json"));
    expect(await id("Copper", "copper(12).JSON")).toBe(await id("Copper", "copper.JSON"));
    expect(await id("Copper", "theme.json")).not.toBe(await id("Silver", "theme (1).json"));
    expect(await id(undefined, "theme.json")).not.toBe(await id(undefined, "theme (1).json"));
  });

  test("skips and counts unusable values but keeps the rest", async () => {
    const { imported } = await importFile(
      jsonFile({
        colors: { ...BACKGROUND, "panel.border": "", "input.background": "#fff;} body { display: none", focusBorder: null },
        tokenColors: [
          { scope: "comment", settings: { foreground: "#445566", fontStyle: "regular wavy" } },
          { scope: "string", settings: { foreground: "blue" } },
          { scope: [], settings: { foreground: "#ff0000" } },
          "nonsense",
        ],
      }),
    );
    expect(imported[0]!.theme.colors).toEqual(BACKGROUND);
    expect(imported[0]!.theme.tokenRules).toEqual([{ scopes: ["comment"], foreground: "#445566", fontStyle: "" }]);
    expect(imported[0]!.skipped).toBe(7);
  });

  test.each([{ version: 1 }, [], "null", { colors: { a: "red" } }])("rejects %j as not a theme", async (content) => {
    await expect(importFile(jsonFile(content))).rejects.toThrow(/not a color theme/);
  });

  test("rejects invalid JSON and other file types", async () => {
    await expect(importFile(jsonFile("{ nope"))).rejects.toThrow(/not valid JSON/);
    await expect(importFile(jsonFile("", "theme.zip"))).rejects.toThrow(/\.vsix or \.json/);
  });

  test("says what to do when some of the colors are in another file", async () => {
    const { imported } = await importFile(jsonFile({ include: "./base.json", colors: BACKGROUND }));
    expect(imported[0]!.notes).toEqual([expect.stringMatching(/missing.*\.\/base\.json.*Generate Color Theme From Current Settings/)]);
  });

  test("reads a theme that VS Code wrote from its current settings", async () => {
    // Inherited colors are comments there, and can leave a comma behind.
    const text = '{\n\t"$schema": "vscode://schemas/color-theme",\n\t"type": "dark",\n\t"colors": {\n\t\t"editor.background": "#1f1f1f",\n\t\t//"tab.border": "#fff",\n\t\t//"list.dropBackground": null\n\t},\n\t"tokenColors": [\n\t\t{\n\t\t\t"scope": ["comment"],\n\t\t\t"settings": { "foreground": "#6A9955" }\n\t\t}\n\t]\n}';
    const { imported } = await importFile(jsonFile(text, "Dark Modern.json"));
    expect(imported).toMatchObject([{ skipped: 0, notes: [], theme: { name: "Dark Modern", type: "dark", colors: { "editor.background": "#1f1f1f" } } }]);
    expect(imported[0]!.theme.tokenRules).toHaveLength(1);
  });

  test("a theme is the same one if its file and its name are the same", async () => {
    const id = async (name: string | undefined, color: string, file = "theme.json") =>
      (await importFile(jsonFile({ name, colors: { "editor.background": color } }, file))).imported[0]!.theme.id;
    const first = await id("First", "#111111");
    expect(await id("First", "#222222")).toBe(first);
    expect(await id("Second", "#111111")).not.toBe(first);
    expect(await id("First", "#111111", "other.json")).not.toBe(first);
    expect(await id(undefined, "#111111")).toBe(await id(undefined, "#222222"));
  });

  test("notes syntax colors in a .tmTheme file", async () => {
    const { imported } = await importFile(jsonFile({ colors: BACKGROUND, tokenColors: "./x.tmTheme" }));
    expect(imported[0]!.notes).toEqual([expect.stringContaining(".tmTheme")]);
  });
});

describe("theme type", () => {
  test.each([
    [{ "editor.background": "#fafafa" }, "light"],
    [{ "editor.background": "#1e1e1e" }, "dark"],
    [{ "editor.foreground": "#1e1e1e" }, "light"],
    [{ "focusBorder": "#123456" }, "dark"],
  ])("is worked out from %j as %s", async (colors, type) => {
    const { imported } = await importFile(jsonFile({ colors }));
    expect(imported[0]!.theme.type).toBe(type);
  });

  test("declared by the package wins over the theme file", async () => {
    const file = vsixFile([{ label: "A", uiTheme: "vs", path: "./a.json" }], { "a.json": { type: "dark", colors: BACKGROUND } });
    expect((await importFile(file)).imported[0]!.theme.type).toBe("light");
  });
});

describe("packages", () => {
  test("imports all four Catppuccin themes", async () => {
    const { imported, failed } = await importFile(fixture("catppuccin"));
    expect(failed).toEqual([]);
    expect(imported.map(({ theme }) => [theme.name, theme.type])).toEqual([
      ["Catppuccin Mocha", "dark"],
      ["Catppuccin Macchiato", "dark"],
      ["Catppuccin Frappé", "dark"],
      ["Catppuccin Latte", "light"],
    ]);
    expect(imported[3]!.theme.colors["editor.background"]).toBe("#eff1f5");
  });

  test("imports both Dracula themes, and does not count their normal and regular font styles as skipped", async () => {
    const { imported, failed } = await importFile(fixture("dracula"));
    expect(failed).toEqual([]);
    expect(imported.map(({ theme }) => theme.name)).toEqual(["Dracula Theme", "Dracula Theme Soft"]);
    expect(imported.map(({ skipped }) => skipped)).toEqual([0, 0]);
  });

  test("uses localized names, then the theme's own name", async () => {
    const themes = [{ label: "%a%", path: "a.json" }, { label: "%b%", path: "b.json" }, { label: "%missing%", path: "c.json" }];
    const { imported } = await importFile(
      vsixFile(themes, {
        "package.nls.json": { a: "First", b: { message: "Second" } },
        "a.json": { colors: BACKGROUND },
        "b.json": { colors: BACKGROUND },
        "c.json": { name: "Own name", colors: BACKGROUND },
      }),
    );
    expect(imported.map(({ theme }) => theme.name)).toEqual(["First", "Second", "Own name"]);
  });

  test("leaves out broken themes and says why", async () => {
    const themes = [
      { label: "Good", path: "./good.json" },
      { label: "Missing", path: "./missing.json" },
      { label: "Broken", path: "./broken.json" },
      { label: "Outside", path: "../../outside.json" },
      { label: "Sibling", path: "../extension.vsixmanifest" },
      { label: "No path" },
      { label: "Old", path: "old.tmTheme" },
    ];
    const { imported, failed } = await importFile(vsixFile(themes, { "good.json": { colors: BACKGROUND }, "broken.json": "{", "old.tmTheme": "<plist/>" }));
    expect(imported.map(({ theme }) => theme.name)).toEqual(["Good"]);
    expect(failed.map(({ name }) => name)).toEqual(["Missing", "Broken", "Outside", "Sibling", "No path", "Old"]);
    expect(failed[2]!.reason).toMatch(/outside the package/);
    expect(failed.at(-1)!.reason).toMatch(/\.tmTheme format, which is not supported/);
  });

  test("gives stable, unique ids", async () => {
    const file = () => vsixFile([{ label: "A", path: "a.json" }, { label: "B", path: "./a.json" }], { "a.json": { colors: BACKGROUND } });
    const ids = (await importFile(file())).imported.map(({ theme }) => theme.id);
    expect(new Set(ids).size).toBe(2);
    expect((await importFile(file())).imported.map(({ theme }) => theme.id)).toEqual(ids);
  });

  test("rejects packages without themes and files that are not packages", async () => {
    await expect(importFile(vsixFile([]))).rejects.toThrow(/no color themes/);
    await expect(importFile(vsixFile(undefined))).rejects.toThrow(/no color themes/);
    await expect(importFile(new File(["not a zip"], "x.vsix"))).rejects.toThrow(/not a valid \.vsix/);
    await expect(importFile(new File([zipSync({ "a.txt": strToU8("a") }) as Uint8Array<ArrayBuffer>], "x.vsix"))).rejects.toThrow(/package\.json is missing/);
  });
});

describe("included files", () => {
  const themes = [{ label: "Child", path: "./themes/child.json" }];

  test("are combined, with the including file taking priority", async () => {
    const { imported } = await importFile(
      vsixFile(themes, {
        "themes/child.json": { include: "./base.json", colors: { focusBorder: "#111111" }, tokenColors: [{ scope: "b", settings: { foreground: "#222222" } }] },
        "themes/base.json": { include: "../root.json", colors: { focusBorder: "#999999", foreground: "#333333" } },
        "root.json": { type: "light", colors: { foreground: "#888888", ...BACKGROUND }, tokenColors: [{ scope: "a", settings: { foreground: "#444444" } }] },
      }),
    );
    const { theme, notes } = imported[0]!;
    expect(notes).toEqual([]);
    expect(theme.type).toBe("light");
    expect(theme.colors).toEqual({ focusBorder: "#111111", foreground: "#333333", ...BACKGROUND });
    expect(theme.tokenRules.map(({ scopes }) => scopes[0])).toEqual(["a", "b"]);
  });

  test.each([
    ["missing", { "themes/child.json": { include: "./gone.json", colors: BACKGROUND } }],
    ["looping", { "themes/child.json": { include: "./b.json", colors: BACKGROUND }, "themes/b.json": { include: "./child.json" } }],
    ["broken", { "themes/child.json": { include: "./b.json", colors: BACKGROUND }, "themes/b.json": "{" }],
    ["outside", { "themes/child.json": { include: "../../../b.json", colors: BACKGROUND } }],
  ])("that are %s are reported and the theme is still imported", async (_case, files) => {
    const { imported } = await importFile(vsixFile(themes, files));
    expect(imported[0]!.theme.colors).toEqual(BACKGROUND);
    expect(imported[0]!.notes).toHaveLength(1);
  });
});

describe("limits", () => {
  const themes = [{ label: "Big", path: "big.json" }, { label: "Small", path: "small.json" }];
  const files = { "big.json": `{"colors":{"a":"${" ".repeat(6 * 1024 * 1024)}"}}`, "small.json": { colors: BACKGROUND } };

  test("reject an oversized file before reading it", async () => {
    const file = new File([], "big.vsix");
    Object.defineProperty(file, "size", { value: MAX_FILE_BYTES + 1 });
    await expect(importFile(file)).rejects.toThrow(/50 MB/);
  });

  test("leave out a theme that unpacks to too much", async () => {
    const { imported, failed } = await importFile(vsixFile(themes, files));
    expect(imported.map(({ theme }) => theme.name)).toEqual(["Small"]);
    expect(failed[0]!.reason).toMatch(/larger than 5 MB/);
  });

  test("hold even when the package understates the unpacked size", async () => {
    const bytes = vsix({ "package.json": { publisher: "t", name: "p", contributes: { themes } }, ...files });
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    for (let offset = 0; offset < bytes.length - 46; offset += 1) {
      if (view.getUint32(offset, true) === 0x02014b50) view.setUint32(offset + 24, 10, true);
    }
    const { imported, failed } = await importFile(new File([bytes], "pack.vsix"));
    expect(imported.map(({ theme }) => theme.name)).toEqual(["Small"]);
    expect(failed[0]!.reason).toMatch(/larger than 5 MB/);
  });

  test("reject a package with too many themes", async () => {
    const many = Array.from({ length: MAX_THEMES + 1 }, () => ({ label: "A", path: "a.json" }));
    await expect(importFile(vsixFile(many, { "a.json": { colors: BACKGROUND } }))).rejects.toThrow(/more than 100/);
  });
});
