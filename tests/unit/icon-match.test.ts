import { describe, expect, test } from "vitest";
import { type ListedItem, pictureFor } from "../../src/file-icons/match";
import type { IconNames, IconPack } from "../../src/file-icons/pack";
import { fixturePack } from "./helpers";

const NONE: IconNames = { fileNames: {}, fileExtensions: {}, languages: {}, folderNames: {}, openFolderNames: {} };
const pack = (names: Partial<IconNames>, light?: Partial<IconNames>): IconPack => ({
  pictures: [], names: { ...NONE, ...names }, ...(light ? { light: { ...NONE, ...light } } : {}),
});
const file = (path: string): ListedItem => ({ path, folder: false });
const folder = (path: string, open = false): ListedItem => ({ path, folder: true, open });

test("files: full name, then the longest extension, then the language, then the default", () => {
  const icons = pack({
    file: 0, fileNames: { "package.json": 1 }, fileExtensions: { json: 2, "d.ts": 3, gitignore: 4 }, languages: { typescript: 5, dockerfile: 6, json: 7 },
  });
  const cases: [string, number][] = [
    ["package.json", 1], ["a/b/Package.JSON", 1], ["other.json", 2], ["a.package.json", 2], ["index.d.ts", 3], ["a.b.d.ts", 3],
    [".gitignore", 4], ["index.ts", 5], ["d.ts", 5], ["Dockerfile", 6], ["unknown.xyz", 0], ["LICENSE", 0], ["json", 0], ["", 0],
  ];
  for (const [path, expected] of cases) expect(pictureFor(icons, file(path), false), path).toBe(expected);
  expect(pictureFor(pack({}), file("a.ts"), false)).toBeUndefined();
});

test("names together with the folder they are in", () => {
  const icons = pack({
    file: 0, folder: 1, fileNames: { "config.yml": 2, ".github/config.yml": 3 }, fileExtensions: { yml: 4, "workflows/yml": 5 },
    folderNames: { workflows: 6, ".github/workflows": 7 },
  });
  const cases: [ListedItem, number][] = [
    [file("config.yml"), 2], [file(".github/config.yml"), 3], [file("a/.github/config.yml"), 3], [file(".github/a/config.yml"), 2],
    [file(".github/workflows/ci.yml"), 5], [file("ci.yml"), 4],
    [folder("workflows"), 6], [folder(".github/workflows"), 7], [folder("src"), 1],
  ];
  for (const [item, expected] of cases) expect(pictureFor(icons, item, false), item.path).toBe(expected);
});

test("folders: open and closed, by name and otherwise", () => {
  const icons = pack({ folder: 0, openFolder: 1, folderNames: { src: 2, docs: 3 }, openFolderNames: { src: 4 } });
  expect([folder("a"), folder("a", true), folder("x/SRC"), folder("x/src", true), folder("docs", true)].map((item) => pictureFor(icons, item, false)))
    .toEqual([0, 1, 2, 4, 3]);
  // A pack without open folders.
  expect(pictureFor(pack({ folder: 0 }), folder("a", true), false)).toBe(0);
  // A file is not a folder of the same name.
  expect(pictureFor(icons, file("src"), false)).toBeUndefined();
});

test("light pages use the icons for them where there are some, and an exact name still goes first", () => {
  const icons = pack({ file: 0, folder: 1, fileNames: { "a.md": 2 }, fileExtensions: { md: 3, js: 4 } }, { file: 5, fileExtensions: { md: 6 } });
  const all = (light: boolean) => [file("x"), file("a.md"), file("b.md"), file("c.js"), folder("d")].map((item) => pictureFor(icons, item, light));
  expect(all(false)).toEqual([0, 2, 3, 4, 1]);
  expect(all(true)).toEqual([5, 2, 6, 4, 1]);
});

test("names that JavaScript's own objects have are nothing special", () => {
  for (const name of ["constructor", "__proto__", "toString", "a.constructor", "a.hasOwnProperty"]) {
    expect(pictureFor(pack({ file: 0, folder: 1 }), file(name), false), name).toBe(0);
    expect(pictureFor(pack({ file: 0, folder: 1 }), folder(name, true), false), name).toBe(1);
  }
});

describe("well-known files and folders have icons of their own", () => {
  const items = [
    ...["README.md", "package.json", "index.ts", "index.js", "main.py", "main.go", "style.css", "index.html", "Dockerfile", ".gitignore", "a.yml", "Main.java"].map(file),
    ...["src", "docs", "test", ".github", ".vscode", "node_modules"].flatMap((name) => [folder(name), folder(name, true)]),
  ];
  for (const [fixture, label] of [["catppuccin-icons", "Catppuccin Mocha"], ["material-icons", "Material Icon Theme"]] as const) {
    test(label, async () => {
      const icons = await fixturePack(fixture, label);
      for (const light of [false, true]) {
        const found = items.map((item) => pictureFor(icons, item, light));
        expect(new Set(found).size).toBe(items.length);
        for (const other of [file("a.unknown"), folder("unknown"), folder("unknown", true)]) {
          expect(found).not.toContain(pictureFor(icons, other, light));
          expect(pictureFor(icons, other, light)).toBeDefined();
        }
      }
      expect(pictureFor(icons, folder(".github/workflows"), false)).not.toBe(pictureFor(icons, folder("unknown"), false));
      if (label.startsWith("Catppuccin")) expect(pictureFor(icons, file(".github/workflows/ci.yml"), false)).not.toBe(pictureFor(icons, file("ci.yml"), false));
    });
  }
});
