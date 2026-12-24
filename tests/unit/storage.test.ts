import { expect, test } from "vitest";
import {
  activateTheme, addFont, addThemes, loadGitHubMode, loadState, removeFont, removeTheme, saveGitHubMode, setFont,
  type StorageArea, upgrade,
} from "../../src/storage";
import { CSS_VERSION } from "../../src/theme/css";
import type { Theme } from "../../src/theme/types";

const theme = (id: string, background = "#ffffff"): Theme => ({
  id, name: id, type: "light", colors: { "editor.background": background }, tokenRules: [],
});

function fakeStorage(data: Record<string, unknown> = {}) {
  const storage = {
    data,
    fail: false,
    get: async (key: string) => structuredClone({ [key]: storage.data[key] }),
    set: async (items: Record<string, unknown>) => {
      if (storage.fail) throw new Error("Quota exceeded");
      storage.data = { ...storage.data, ...structuredClone(items) };
    },
  };
  return storage as typeof storage & StorageArea;
}

const applied = (storage: { data: Record<string, unknown> }) =>
  storage.data.applied as { css: string; type: string | null; version: number } | null;

test("starts empty, with theming on", async () => {
  expect(await loadState(fakeStorage())).toEqual({
    themes: [], activeId: null, fonts: [], font: { family: "", inline: false, ligatures: false },
  });
});

test("the first theme of the first import becomes active", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a", "#aaaaaa"), theme("b")]);
  expect(await loadState(storage)).toMatchObject({ activeId: "a" });
  expect(applied(storage)).toMatchObject({ type: "light", version: CSS_VERSION });
  expect(applied(storage)!.css).toContain("--bgColor-default: #aaaaaa");
});

test("later imports do not change the active theme", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a")]);
  await addThemes(storage, [theme("b")]);
  expect((await loadState(storage)).activeId).toBe("a");
});

test("an import while no theme is active turns its first theme on", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a")]);
  await activateTheme(storage, null);
  await addThemes(storage, [theme("b"), theme("c")]);
  expect((await loadState(storage)).activeId).toBe("b");
});

test("a library saved with the separate on/off setting off has no active theme", async () => {
  const saved = { themes: [theme("a"), theme("b")], activeId: "b" };
  expect(await loadState(fakeStorage({ state: { ...saved, enabled: false } }))).toMatchObject({ ...saved, activeId: null });
  const storage = fakeStorage({ state: { ...saved, enabled: true } });
  expect(await loadState(storage)).toMatchObject(saved);
  await activateTheme(storage, "a");
  expect(storage.data.state).not.toHaveProperty("enabled");
});

test("importing a theme again updates it in place", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a"), theme("b")]);
  await addThemes(storage, [theme("a", "#123456")]);
  const state = await loadState(storage);
  expect(state.themes.map(({ id }) => id)).toEqual(["a", "b"]);
  expect(state.activeId).toBe("a");
  expect(applied(storage)!.css).toContain("--bgColor-default: #123456");
});

test("turning a theme off and on keeps the themes", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a"), theme("b")]);
  await activateTheme(storage, "b");
  await activateTheme(storage, null);
  expect(applied(storage)).toBeNull();
  await activateTheme(storage, "b");
  expect(await loadState(storage)).toMatchObject({ activeId: "b", themes: [{ id: "a" }, { id: "b" }] });
  expect(applied(storage)).not.toBeNull();
});

test("removing the active theme stops theming, removing another does not", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a"), theme("b"), theme("c")]);
  await removeTheme(storage, "b");
  expect(await loadState(storage)).toMatchObject({ activeId: "a", themes: [{ id: "a" }, { id: "c" }] });
  await removeTheme(storage, "a");
  expect(await loadState(storage)).toMatchObject({ activeId: null, themes: [{ id: "c" }] });
  expect(applied(storage)).toBeNull();
});

test("a failed save leaves everything as it was", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a")]);
  const before = structuredClone(storage.data);
  storage.fail = true;
  await expect(addThemes(storage, [theme("b")])).rejects.toThrow("Quota exceeded");
  expect(storage.data).toEqual(before);
});

test("CSS from another version is rebuilt, current CSS is left alone", async () => {
  const storage = fakeStorage();
  await addThemes(storage, [theme("a")]);
  const current = applied(storage)!;
  storage.data.applied = { ...current, css: "current" };
  await upgrade(storage, () => true);
  expect(applied(storage)!.css).toBe("current");
  storage.data.applied = { ...current, css: "old", version: CSS_VERSION - 1 };
  await upgrade(storage, () => true);
  expect(applied(storage)).toEqual(current);
});

test("changes made at the same time are all kept", async () => {
  const storage = fakeStorage();
  await Promise.all([setFont(storage, { inline: true }), addThemes(storage, [theme("a")]), addThemes(storage, [theme("b")])]);
  const state = await loadState(storage);
  expect(state.font.inline).toBe(true);
  expect(state.themes.map(({ id }) => id)).toEqual(["a", "b"]);
});

test("a change still works after one that could not be saved", async () => {
  const storage = fakeStorage();
  storage.fail = true;
  await expect(setFont(storage, { inline: true })).rejects.toThrow("Quota exceeded");
  storage.fail = false;
  expect((await setFont(storage, { inline: true })).font.inline).toBe(true);
});

test("a font works without a theme, and keeps GitHub's appearance", async () => {
  const storage = fakeStorage();
  await setFont(storage, { family: "Hack" });
  expect(applied(storage)).toMatchObject({ type: null, version: CSS_VERSION });
  expect(applied(storage)!.css).toContain('font-family: "Hack"');
  expect(applied(storage)!.css).not.toContain("--bgColor-default");
  await setFont(storage, { family: "" });
  expect(applied(storage)).toBeNull();
});

test("font settings survive every change to the themes", async () => {
  const storage = fakeStorage();
  const font = { family: "Hack", inline: true, ligatures: true };
  await setFont(storage, font);
  const changes = [
    () => addThemes(storage, [theme("a"), theme("b")]),
    () => activateTheme(storage, "b"),
    () => addThemes(storage, [theme("b", "#123456")]),
    () => removeTheme(storage, "a"),
    () => activateTheme(storage, null),
  ];
  for (const change of changes) {
    expect((await change()).font).toEqual(font);
    expect(applied(storage)!.css).toContain('font-family: "Hack"');
  }
  expect(applied(storage)!.type).toBeNull();
  expect(await activateTheme(storage, "b")).toMatchObject({ activeId: "b", font });
  expect(applied(storage)).toMatchObject({ type: "light" });
  expect(applied(storage)!.css).toContain("--bgColor-default: #123456");
});

test("clearing the font keeps the other font settings", async () => {
  const storage = fakeStorage();
  await setFont(storage, { family: "Hack", inline: true });
  await setFont(storage, { family: "" });
  expect((await setFont(storage, { family: "Consolas" })).font).toEqual({ family: "Consolas", inline: true, ligatures: false });
});

test("a library saved before font settings existed still loads", async () => {
  const storage = fakeStorage({
    state: { themes: [theme("a")], activeId: "a", enabled: true },
    applied: { css: "", type: "light", version: CSS_VERSION - 1 },
  });
  await upgrade(storage, () => true);
  expect(await loadState(storage)).toMatchObject({ activeId: "a", fonts: [], font: { family: "" } });
  expect(applied(storage)).toMatchObject({ type: "light", version: CSS_VERSION });
  expect(applied(storage)!.css).not.toContain("font-family");
});

test("an added font is used, and adding it again does not list it twice", async () => {
  const storage = fakeStorage();
  await addFont(storage, "Hack");
  await setFont(storage, { ligatures: true });
  expect(await addFont(storage, "Consolas")).toMatchObject({ fonts: ["Hack", "Consolas"], font: { family: "Consolas", ligatures: true } });
  expect(applied(storage)!.css).toContain('font-family: "Consolas"');
  expect(await addFont(storage, "Hack")).toMatchObject({ fonts: ["Hack", "Consolas"], font: { family: "Hack", ligatures: true } });
});

test("a font that is turned off stays in the list", async () => {
  const storage = fakeStorage();
  await addFont(storage, "Hack");
  expect(await setFont(storage, { family: "" })).toMatchObject({ fonts: ["Hack"], font: { family: "" } });
  expect(applied(storage)).toBeNull();
});

test("removing the font in use returns to GitHub's font, removing another does not", async () => {
  const storage = fakeStorage();
  for (const name of ["Hack", "Consolas", "Courier New"]) await addFont(storage, name);
  expect(await removeFont(storage, "Hack")).toMatchObject({ fonts: ["Consolas", "Courier New"], font: { family: "Courier New" } });
  expect(await removeFont(storage, "Courier New")).toMatchObject({ fonts: ["Consolas"], font: { family: "" } });
  expect(applied(storage)).toBeNull();
});

test("a font that cannot be saved leaves the list as it was", async () => {
  const storage = fakeStorage();
  await addFont(storage, "Hack");
  const before = structuredClone(storage.data);
  storage.fail = true;
  await expect(addFont(storage, "Consolas")).rejects.toThrow("Quota exceeded");
  await expect(removeFont(storage, "Hack")).rejects.toThrow("Quota exceeded");
  expect(storage.data).toEqual(before);
});

test.each([
  ["Hack", ["Hack"]],
  ["'Fira Code', \"Hack\", Consolas, monospace", ["Hack"]],
  ["Fira Code", []],
  ["monospace", []],
  ["", []],
])("a font typed in an earlier version as %j becomes the list %j", async (family, fonts) => {
  const storage = fakeStorage({
    state: { themes: [theme("a")], activeId: "a", font: { family, inline: true, ligatures: true } },
    applied: { css: `font-family: ${family}`, type: "light", version: CSS_VERSION },
  });
  await upgrade(storage, (name) => ["Hack", "Consolas"].includes(name));
  const state = await loadState(storage);
  expect(state).toMatchObject({ activeId: "a", fonts, font: { family: fonts[0] ?? "", inline: true, ligatures: true } });
  expect(applied(storage)!.css.includes("font-family: ")).toBe(fonts.length > 0);

  // Only once: a font that is uninstalled later stays in the list.
  await upgrade(storage, () => false);
  expect(await loadState(storage)).toEqual(state);
});

test("GitHub's mode is saved only when it is known and has changed", async () => {
  const storage = fakeStorage();
  let saves = 0;
  const { set } = storage;
  storage.set = (items: Record<string, unknown>) => (saves++, set(items));
  expect(await loadGitHubMode(storage)).toBe("auto");
  for (const mode of ["auto", null, "purple", "dark", "dark", "light", "auto"]) await saveGitHubMode(storage, mode);
  expect(saves).toBe(3);
  expect(await loadGitHubMode(storage)).toBe("auto");
  await saveGitHubMode(storage, "dark");
  expect(await loadGitHubMode(storage)).toBe("dark");
  expect(await loadState(storage)).toMatchObject({ themes: [], fonts: [] });
});
