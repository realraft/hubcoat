import { describe, expect, test } from "vitest";
import { MAX_PACK_BYTES, MAX_PICTURE_BYTES } from "../../src/file-icons/pack";
import { pictureUrl } from "../../src/file-icons/picture";
import { importFile } from "../../src/theme/import";
import { fixture, iconFile, jsonFile, svg, vsixFile } from "./helpers";

const only = async (file: File) => {
  const { imported, iconPacks, failed } = await importFile(file);
  expect(imported).toEqual([]);
  expect(failed).toEqual([]);
  expect(iconPacks).toHaveLength(1);
  return iconPacks[0]!;
};
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe("real packages", () => {
  test("Catppuccin has four packs, with nothing left out", async () => {
    const { imported, iconPacks, failed } = await importFile(fixture("catppuccin-icons"));
    expect([imported, failed]).toEqual([[], []]);
    expect(iconPacks.map(({ name, leftOut }) => [name, leftOut])).toEqual([
      ["Catppuccin Mocha", 0], ["Catppuccin Latte", 0], ["Catppuccin Frappé", 0], ["Catppuccin Macchiato", 0],
    ]);
    expect(new Set(iconPacks.map(({ id }) => id)).size).toBe(4);
    for (const { pack } of iconPacks) {
      expect(pack.pictures.length).toBeGreaterThan(600);
      expect(pack.light).toBeUndefined();
    }
  });

  test("Material Icon Theme has icons for light pages, with nothing left out", async () => {
    const { name, pack, leftOut } = await only(fixture("material-icons"));
    expect([name, leftOut]).toEqual(["Material Icon Theme", 0]);
    expect(Object.keys(pack.names.folderNames).length).toBeGreaterThan(4000);
    expect(Object.keys(pack.light!.fileNames).length).toBeGreaterThan(100);
  });
});

test("reads SVG and PNG pictures, each once, and only the ones that are used", async () => {
  const { id, name, pack, leftOut } = await only(iconFile({
    iconDefinitions: {
      a: { iconPath: "./a.svg" }, b: { iconPath: "../pictures/b.PNG" }, same: { iconPath: "a.svg" }, unused: { iconPath: "./c.svg" },
    },
    file: "a", folder: "b", fileNames: { "README.md": "same" },
  }, { "icons/a.svg": svg("<!-- ü -->"), "pictures/b.PNG": PNG, "icons/c.svg": svg() }));
  expect([id, name, leftOut]).toEqual(["test.pack:extension/icons/list.json", "Mine", 0]);
  expect(pack.pictures).toEqual([svg("<!-- ü -->"), "data:image/png;base64,iVBORw0KGgoBAgM="]);
  expect(pack.names).toMatchObject({ file: 0, folder: 1, fileNames: { "readme.md": 0 } });
  expect(pack.pictures.map(pictureUrl)).toEqual([`data:image/svg+xml,${encodeURIComponent(svg("<!-- ü -->"))}`, pack.pictures[1]]);
});

test("a package can have color themes and icon packs", async () => {
  const { imported, iconPacks, failed } = await importFile(vsixFile(
    [{ label: "Colors", path: "theme.json" }, { label: "Broken", path: "missing.json" }],
    { "theme.json": { colors: { "editor.background": "#ffffff" } }, "icons.json": { iconDefinitions: { a: { iconPath: "a.svg" } }, file: "a" }, "a.svg": svg() },
    [{ label: "Icons", path: "icons.json" }, { path: "../../outside.json" }, "nonsense"],
  ));
  expect(imported.map(({ theme }) => theme.name)).toEqual(["Colors"]);
  expect(iconPacks.map(({ name }) => name)).toEqual(["Icons"]);
  expect(failed.map(({ name, reason }) => `${name}: ${reason}`)).toEqual([
    expect.stringMatching(/^Broken: .*missing/),
    expect.stringMatching(/^Icon pack 2: .*outside the package/),
    expect.stringMatching(/^Icon pack 3: .*does not say where/),
  ]);
});

test.each([undefined, []])("a package with neither says so", async (nothing) => {
  await expect(importFile(vsixFile(nothing, {}, nothing))).rejects.toThrow("no color themes or file icons");
});

test("leaves out and counts icons whose picture cannot be used", async () => {
  const { pack, leftOut } = await only(iconFile({
    iconDefinitions: {
      good: { iconPath: "good.svg" }, missing: { iconPath: "missing.svg" }, outside: { iconPath: "../../../good.svg" },
      gif: { iconPath: "a.gif" }, text: { iconPath: "text.svg" }, fake: { iconPath: "fake.png" }, font: { fontCharacter: "\\E001" }, large: { iconPath: "large.svg" },
      unused: { iconPath: "missing.svg" },
    },
    file: "missing", folder: "good",
    fileNames: { a: "outside", b: "gif", c: "text", d: "fake", e: "font", f: "large", g: "good", h: "not defined", i: 5 },
  }, {
    "icons/good.svg": svg(), "icons/a.gif": "GIF89a", "icons/text.svg": 'data:image/png;base64,") } * { display: none', "icons/fake.png": "x",
    "icons/large.svg": svg(" ".repeat(MAX_PICTURE_BYTES)),
  }));
  expect(leftOut).toBe(7);
  expect(pack.pictures).toEqual([svg()]);
  expect(pack.names).toMatchObject({ folder: 0, fileNames: { g: 0 } });
  expect(pack.names.file).toBeUndefined();
  expect(Object.keys(pack.names.fileNames)).toEqual(["g"]);
});

describe("pictures that take too long to draw", () => {
  const NAMES = [..."abcdefghijkl"];
  const nested = (levels: number, use: (id: string) => string) =>
    NAMES.slice(1, levels + 1).map((name, index) => `<g id="${name}">${use(NAMES[index]!).repeat(3)}</g>`).join("");
  const plain = (id: string) => `<use href="#${id}"/>`;
  const entity = (value: string) => `<!DOCTYPE svg [<!ENTITY u ${value}>]>${svg("&u;")}`;
  const leftOut = async (picture: string) => {
    const icons = { iconDefinitions: { good: { iconPath: "good.svg" }, a: { iconPath: "a.svg" } }, file: "good", folder: "a" };
    return (await only(iconFile(icons, { "icons/good.svg": svg(), "icons/a.svg": picture }))).leftOut;
  };

  test.each([
    ["repeated parts in repeated parts", svg(nested(11, plain))],
    ["the same with a prefix", svg(nested(11, (id) => `<s:use xlink:href="#${id}"></s:use>`))],
    ["fewer of them around a large part", svg(`<g id="a">${'<path d="M0 0h9"/>'.repeat(5000)}</g>${nested(4, plain)}`)],
    ["markup in an entity", entity("'<use href=\"#a\"/>'")],
    ["the same written as a number", entity('"&#60;use/>"')],
    ["an SVG file inside", svg('<image href="data:image/svg+xml;base64,PHN2Zz4="/>')],
  ])("%s", async (_, picture) => expect(await leftOut(picture)).toBe(1));

  test.each([
    ["a few repeated parts", svg(nested(2, plain))],
    ["the name of a format in an entity", entity('"http://www.w3.org/2000/svg"')],
    ["a PNG file inside", svg('<image href="data:image/png;base64,iVBORw0KGgo="/>')],
    ["the usual notes of a drawing program", svg("<metadata><dc:format>image/svg+xml</dc:format></metadata>")],
  ])("%s is not a problem", async (_, picture) => expect(await leftOut(picture)).toBe(0));
});

test("an icon left empty for light pages is not a problem", async () => {
  const { pack, leftOut } = await only(iconFile({
    iconDefinitions: { a: { iconPath: "a.svg" }, empty: { iconPath: "" }, js: { iconPath: "js.svg" } },
    file: "a", light: { file: "empty", languageIds: { javascript: "js" } },
  }, { "icons/a.svg": svg(), "icons/js.svg": svg("js") }));
  expect(leftOut).toBe(0);
  expect(pack.light!.file).toBeUndefined();
  expect(pack.light!.languages).toEqual({ javascript: 1 });
});

test.each([
  ["icons drawn with a font", { iconDefinitions: { a: { fontCharacter: "\\E001", fontId: "x" } }, file: "a" }, /font, which is not supported/],
  ["no usable icons", { iconDefinitions: { a: { iconPath: "missing.svg" } }, file: "a" }, /no icons that can be used/],
  ["nothing in use", { iconDefinitions: {} }, /no icons that can be used/],
  ["another kind of file", { colors: {} }, /not a file icon theme/],
])("a pack with %s is not added", async (_, icons, reason) => {
  const { iconPacks, failed } = await importFile(iconFile(icons, {}));
  expect(iconPacks).toEqual([]);
  expect(failed).toEqual([{ name: "Mine", reason: expect.stringMatching(reason) }]);
});

test("a pack that is too large in total is not added", async () => {
  const count = MAX_PACK_BYTES / MAX_PICTURE_BYTES + 2;
  const names = Array.from({ length: count }, (_, index) => `${index}`);
  const { iconPacks, failed } = await importFile(iconFile({
    iconDefinitions: Object.fromEntries(names.map((name) => [name, { iconPath: `${name}.svg` }])),
    fileNames: Object.fromEntries(names.map((name) => [name, name])),
  }, Object.fromEntries(names.map((name) => [`icons/${name}.svg`, svg(" ".repeat(MAX_PICTURE_BYTES - 100))]))));
  expect(iconPacks).toEqual([]);
  expect(failed[0]!.reason).toMatch(/larger than 20 MB in total/);
});

test("a list of icons without its pictures says what to import instead", async () => {
  await expect(importFile(jsonFile({ iconDefinitions: {} }))).rejects.toThrow(/Import the \.vsix package/);
});
