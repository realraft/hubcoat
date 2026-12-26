import { describe, expect, test, vi } from "vitest";
import {
  activateTheme, addFont, addImported, chooseIconPack, iconsKey, loadGitHubMode, loadIconPack, loadIconSettings, loadState, rebuildCss,
  removeFont, removeIconPack, removeTheme, type SavedApplied, saveGitHubMode, setFollowSystem, setFont, setIconSettings, type StorageArea,
} from "../../src/storage";
import type { IconNames } from "../../src/file-icons/pack";
import { importFile } from "../../src/theme/import";
import { fixture, makeTheme } from "./helpers";

const theme = (id: string, background = "#ffffff") => ({ ...makeTheme({ "editor.background": background }), id, name: id });

function fakeStorage(data: Record<string, unknown> = {}) {
  const storage = {
    data,
    fail: false,
    get: async (key: string) => structuredClone({ [key]: storage.data[key] }),
    set: async (items: Record<string, unknown>) => {
      if (storage.fail) throw new Error("Quota exceeded");
      storage.data = { ...storage.data, ...structuredClone(items) };
    },
    remove: async (key: string) => {
      delete storage.data[key];
    },
  };
  return storage as typeof storage & StorageArea;
}

const applied = (storage: { data: Record<string, unknown> }) =>
  storage.data.applied as { css: string; type: string | null } | null;

test("starts empty", async () => {
  expect(await loadState(fakeStorage())).toEqual({
    themes: [], activeId: null, lightId: null, darkId: null, followSystem: false, fonts: [], font: { family: "", inline: false, ligatures: false },
    iconPacks: [], iconPackId: null, iconSettings: { changedFiles: true, signAtEnd: false },
  });
});

test("an import only adds to the list, whether something is in use or not", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a", "#aaaaaa"), theme("b")], [iconPack("a")]);
  expect(await loadState(storage)).toMatchObject({ themes: [{ id: "a" }, { id: "b" }], activeId: null, lightId: null, darkId: null, iconPackId: null });
  expect(applied(storage)).toBeNull();
  expect(await loadIconPack(storage)).toBeNull();

  await activateTheme(storage, "a");
  await chooseIconPack(storage, "a");
  await addImported(storage, [theme("c")], [iconPack("c")]);
  expect(await loadState(storage)).toMatchObject({ activeId: "a", iconPackId: "a" });
  expect(applied(storage)).toMatchObject({ type: "light" });
  expect(applied(storage)!.css).toContain("--bgColor-default: #aaaaaa");
});

test("importing a theme again updates it in place", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a"), theme("b")]);
  await activateTheme(storage, "a");
  await addImported(storage, [theme("a", "#123456")]);
  const state = await loadState(storage);
  expect(state.themes.map(({ id }) => id)).toEqual(["a", "b"]);
  expect(state.activeId).toBe("a");
  expect(applied(storage)!.css).toContain("--bgColor-default: #123456");
});

test("choosing GitHub's own colors keeps the themes", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a"), theme("b")]);
  await activateTheme(storage, "b");
  await activateTheme(storage, null);
  expect(applied(storage)).toBeNull();
  await activateTheme(storage, "b");
  expect(await loadState(storage)).toMatchObject({ activeId: "b", themes: [{ id: "a" }, { id: "b" }] });
  expect(applied(storage)).not.toBeNull();
});

test("removing the active theme stops theming, removing another does not", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a"), theme("b"), theme("c")]);
  await activateTheme(storage, "a");
  await removeTheme(storage, "b");
  expect(await loadState(storage)).toMatchObject({ activeId: "a", themes: [{ id: "a" }, { id: "c" }] });
  await removeTheme(storage, "a");
  expect(await loadState(storage)).toMatchObject({ activeId: null, themes: [{ id: "c" }] });
  expect(applied(storage)).toBeNull();
});

describe("switching with the system", () => {
  const [day, dusk, night] = [theme("day"), theme("dusk", "#eeeeee"), { ...theme("night", "#111111"), type: "dark" as const }];
  const both = (storage: { data: Record<string, unknown> }) => storage.data.applied as Extract<SavedApplied, { light: unknown }>;
  const choice = async (storage: StorageArea) => {
    const { activeId, lightId, darkId, followSystem } = await loadState(storage);
    return { activeId, lightId, darkId, followSystem };
  };

  /** Imports the themes and chooses them, so that the last one is in use. */
  const importAndChoose = async (storage: StorageArea, ...themes: Parameters<typeof addImported>[1]) => {
    await addImported(storage, themes);
    for (const { id } of themes) await activateTheme(storage, id);
  };

  test("the last light and the last dark theme that were chosen are ready for it", async () => {
    const storage = fakeStorage();
    await importAndChoose(storage, dusk, day, night);
    expect(await choice(storage)).toEqual({ activeId: "night", lightId: "day", darkId: "night", followSystem: false });
    expect(applied(storage)).toMatchObject({ type: "dark" });
    await setFollowSystem(storage, true, "dark");
    expect(both(storage)).toMatchObject({ light: { type: "light" }, dark: { type: "dark" } });
    expect(both(storage).light!.css).toContain("--bgColor-default: #ffffff");
    expect(both(storage).dark!.css).toContain("--bgColor-default: #111111");
  });

  test("a chosen theme is for the mode of its kind, and is remembered while the setting is off", async () => {
    const storage = fakeStorage();
    await addImported(storage, [day, dusk, night]);
    await activateTheme(storage, "dusk");
    await activateTheme(storage, "night");
    expect(await choice(storage)).toMatchObject({ activeId: "night", lightId: "dusk", darkId: "night" });
    await setFollowSystem(storage, true, "light");
    await activateTheme(storage, "day");
    expect(await choice(storage)).toMatchObject({ lightId: "day", darkId: "night" });
  });

  test.each([["light", "day"], ["dark", "night"]] as const)("turning it off while the system is %s keeps what shows", async (system, shown) => {
    const storage = fakeStorage();
    await importAndChoose(storage, day, night);
    await setFollowSystem(storage, true, system);
    await setFollowSystem(storage, false, system);
    expect(await choice(storage)).toEqual({ activeId: shown, lightId: "day", darkId: "night", followSystem: false });
    expect(applied(storage)).toMatchObject({ type: system });
  });

  test("a mode without a theme has GitHub's colors, and keeps the code font", async () => {
    const storage = fakeStorage();
    await importAndChoose(storage, night);
    await setFollowSystem(storage, true, "light");
    expect(both(storage)).toMatchObject({ light: null, dark: { type: "dark" } });
    await setFont(storage, { family: "Hack" });
    expect(both(storage).light).toMatchObject({ type: null });
    expect(both(storage).light!.css).toContain('"Hack"');
    expect(both(storage).light!.css).not.toContain("--bgColor-default");
    expect(both(storage).dark!.css).toContain('"Hack"');
    // Turned off in that mode, GitHub keeps its colors, and the dark theme is there for the next time.
    await setFollowSystem(storage, false, "light");
    expect(await choice(storage)).toMatchObject({ activeId: null, darkId: "night" });
  });

  test("removing one theme keeps the other, and Primer clears both", async () => {
    const storage = fakeStorage();
    await importAndChoose(storage, night, day);
    await setFollowSystem(storage, true, "dark");
    await removeTheme(storage, "night");
    expect(await choice(storage)).toEqual({ activeId: "day", lightId: "day", darkId: null, followSystem: true });
    expect(both(storage)).toMatchObject({ light: { type: "light" }, dark: null });
    // An import does not fill the other place.
    await addImported(storage, [night]);
    expect(await choice(storage)).toMatchObject({ darkId: null });
    await activateTheme(storage, null);
    expect(await choice(storage)).toEqual({ activeId: null, lightId: null, darkId: null, followSystem: true });
    expect(both(storage)).toMatchObject({ light: null, dark: null });
    await addImported(storage, [day, night]);
    expect(await choice(storage)).toMatchObject({ lightId: null, darkId: null });
  });

  test("the theme in use in a library from before counts as the last one of its kind", async () => {
    const storage = fakeStorage({ state: { themes: [day, night], activeId: "night" } });
    expect(await choice(storage)).toEqual({ activeId: "night", lightId: null, darkId: "night", followSystem: false });
  });

  test("a theme that comes back dark instead of light is no longer the light one", async () => {
    const storage = fakeStorage();
    await importAndChoose(storage, day, night);
    await setFollowSystem(storage, true, "light");
    expect(await loadState(storage)).toMatchObject({ lightId: "day", darkId: "night" });
    await addImported(storage, [{ ...night, id: "day" }]);
    expect(await loadState(storage)).toMatchObject({ lightId: null, darkId: "night" });
    expect(both(storage)).toMatchObject({ light: null, dark: { type: "dark" } });
  });

  test("the theme in use stays in use when it comes back dark instead of light", async () => {
    const storage = fakeStorage();
    await importAndChoose(storage, night, day);
    const state = await addImported(storage, [{ ...night, id: "day" }]);
    expect(state).toMatchObject({ activeId: "day", lightId: null, darkId: "day" });
    expect(applied(storage)).toMatchObject({ type: "dark" });
  });

  test("CSS for both modes is rebuilt when one of them changed", async () => {
    const storage = fakeStorage();
    await importAndChoose(storage, day, night);
    await setFollowSystem(storage, true, "dark");
    const current = both(storage);
    storage.data.applied = { ...current, dark: { ...current.dark, css: "old" } };
    await rebuildCss(storage);
    expect(both(storage)).toEqual(current);
  });
});

test("a failed save leaves everything as it was", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a")]);
  const before = structuredClone(storage.data);
  storage.fail = true;
  await expect(addImported(storage, [theme("b")])).rejects.toThrow("Quota exceeded");
  expect(storage.data).toEqual(before);
});

test("CSS that this version builds differently is rebuilt, current CSS is left alone", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a")]);
  await activateTheme(storage, "a");
  const current = applied(storage)!;
  // Browsers do not keep the order. A version before this one also saved a number.
  storage.data.applied = { version: 20, type: current.type, css: current.css };
  storage.fail = true;
  await rebuildCss(storage);
  storage.fail = false;
  for (const old of [{ ...current, css: "old" }, { ...current, type: "dark" }, null]) {
    storage.data.applied = old;
    await rebuildCss(storage);
    expect(applied(storage)).toEqual(current);
  }
});

test("nothing is saved before the first change", async () => {
  const storage = fakeStorage();
  await rebuildCss(storage);
  expect(storage.data).toEqual({});
});

test.each(["onInstalled", "onStartup"])("the background script rebuilds old CSS: %s", async (event) => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a")]);
  await activateTheme(storage, "a");
  const current = applied(storage)!;
  storage.data.applied = { ...current, css: "old" };
  const listeners: Record<string, () => void> = {};
  const on = (name: string) => ({ addListener: (listener: () => void) => { listeners[name] = listener; } });
  vi.stubGlobal("chrome", { runtime: { onInstalled: on("onInstalled"), onStartup: on("onStartup") }, storage: { local: storage } });
  vi.resetModules();
  await import("../../src/background");
  expect(applied(storage)!.css).toBe("old");
  listeners[event]!();
  await vi.waitFor(() => expect(applied(storage)).toEqual(current));
  vi.unstubAllGlobals();
});

test("changes made at the same time are all kept", async () => {
  const storage = fakeStorage();
  await Promise.all([setFont(storage, { inline: true }), addImported(storage, [theme("a")]), addImported(storage, [theme("b")])]);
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
  expect(applied(storage)).toMatchObject({ type: null });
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
    () => addImported(storage, [theme("a"), theme("b")]),
    () => activateTheme(storage, "b"),
    () => addImported(storage, [theme("b", "#123456")]),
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

test("choosing GitHub's own font keeps the other font settings", async () => {
  const storage = fakeStorage();
  await setFont(storage, { family: "Hack", inline: true });
  await setFont(storage, { family: "" });
  expect((await setFont(storage, { family: "Consolas" })).font).toEqual({ family: "Consolas", inline: true, ligatures: false });
});

test("a library saved before font settings existed still loads", async () => {
  const storage = fakeStorage({
    state: { themes: [theme("a")], activeId: "a" },
    applied: { css: "", type: "light" },
  });
  await rebuildCss(storage);
  expect(await loadState(storage)).toMatchObject({ activeId: "a", fonts: [], font: { family: "" } });
  expect(applied(storage)).toMatchObject({ type: "light" });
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

test("a font that is not in use stays in the list", async () => {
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

const NONE: IconNames = { fileNames: {}, fileExtensions: {}, languages: {}, folderNames: {}, openFolderNames: {} };
const iconPack = (id: string, picture = `<svg>${id}</svg>`) => ({
  id, name: id, leftOut: 0, pack: { pictures: [picture, "<svg>js</svg>"], names: { ...NONE, folder: 0, fileExtensions: { js: 1 } } },
});

test("a pack's icons are saved apart from the list", async () => {
  const storage = fakeStorage();
  expect(await loadIconPack(storage)).toBeNull();
  const state = await addImported(storage, [], [iconPack("a"), iconPack("b")]);
  expect(state.iconPacks).toEqual([
    { id: "a", name: "a", preview: ["<svg>a</svg>", "<svg>js</svg>", null, null] },
    { id: "b", name: "b", preview: ["<svg>b</svg>", "<svg>js</svg>", null, null] },
  ]);
  await chooseIconPack(storage, "a");
  expect(await loadIconPack(storage)).toEqual(iconPack("a").pack);
  await chooseIconPack(storage, "b");
  expect(await loadIconPack(storage)).toEqual(iconPack("b").pack);
  await chooseIconPack(storage, null);
  expect(await loadIconPack(storage)).toBeNull();
  // Neither a theme nor a font.
  expect(applied(storage)).toBeNull();
});

test("a change made while an icon pack is imported comes after it, and its result has the pack", async () => {
  const storage = fakeStorage();
  const { iconPacks } = await importFile(fixture("catppuccin-icons"));
  const [, state] = await Promise.all([addImported(storage, [], iconPacks), activateTheme(storage, null)]);
  expect(state.iconPacks).toHaveLength(4);
});

test("importing an icon pack again updates it in place, and a pack in use stays in use", async () => {
  const storage = fakeStorage();
  await addImported(storage, [], [iconPack("a"), iconPack("b")]);
  await chooseIconPack(storage, "b");
  const state = await addImported(storage, [theme("t")], [iconPack("a"), iconPack("b", "<svg>new</svg>"), iconPack("c")]);
  expect(state).toMatchObject({ iconPackId: "b", iconPacks: [{ id: "a" }, { id: "b" }, { id: "c" }] });
  expect(state.iconPacks[1]!.preview[0]).toBe("<svg>new</svg>");
  expect((await loadIconPack(storage))!.pictures[0]).toBe("<svg>new</svg>");
});

test("a removed icon pack leaves nothing behind", async () => {
  const storage = fakeStorage();
  await addImported(storage, [], [iconPack("a"), iconPack("b")]);
  await chooseIconPack(storage, "a");
  expect(await removeIconPack(storage, "b")).toMatchObject({ iconPackId: "a", iconPacks: [{ id: "a" }] });
  expect(storage.data).not.toHaveProperty(iconsKey("b"));
  expect(await removeIconPack(storage, "a")).toMatchObject({ iconPackId: null, iconPacks: [] });
  expect(storage.data).not.toHaveProperty(iconsKey("a"));
  expect(await loadIconPack(storage)).toBeNull();
});

test("an icon pack is removed even if its icons cannot be deleted", async () => {
  const storage = fakeStorage();
  await addImported(storage, [], [iconPack("a")]);
  await chooseIconPack(storage, "a");
  storage.remove = async () => { throw new Error("Storage failed"); };
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await removeIconPack(storage, "a")).toMatchObject({ iconPackId: null, iconPacks: [] });
  expect(logged).toHaveBeenCalledOnce();
  logged.mockRestore();
});

test("an icon pack that cannot be saved leaves everything as it was", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a")], [iconPack("a")]);
  const before = structuredClone(storage.data);
  storage.fail = true;
  await expect(addImported(storage, [theme("b")], [iconPack("b")])).rejects.toThrow("Quota exceeded");
  expect(storage.data).toEqual(before);
});

test("icon packs and themes do not affect each other", async () => {
  const storage = fakeStorage();
  await addImported(storage, [theme("a"), theme("b")], [iconPack("a")]);
  await chooseIconPack(storage, "a");
  await activateTheme(storage, "b");
  await removeTheme(storage, "b");
  await setFont(storage, { family: "Hack" });
  expect(await loadState(storage)).toMatchObject({ activeId: null, iconPackId: "a" });
  expect(await removeIconPack(storage, "a")).toMatchObject({ themes: [{ id: "a" }], font: { family: "Hack" } });
});

test("a library saved before icon packs existed still loads", async () => {
  const storage = fakeStorage({ state: { themes: [theme("a")], activeId: "a", fonts: ["Hack"], font: { family: "Hack", inline: true, ligatures: false } } });
  expect(await loadState(storage)).toMatchObject({ activeId: "a", fonts: ["Hack"], iconPacks: [], iconPackId: null });
  expect(await loadIconPack(storage)).toBeNull();
  expect(await addImported(storage, [], [iconPack("a")])).toMatchObject({ activeId: "a", iconPacks: [{ id: "a" }], font: { inline: true } });
});

test("the settings for icons are saved for GitHub's pages, and survive every change to the packs", async () => {
  // From a version without them.
  const storage = fakeStorage({ state: { themes: [theme("a")], activeId: "a" } });
  expect(await loadIconSettings(storage)).toEqual({ changedFiles: true, signAtEnd: false });
  await setIconSettings(storage, { signAtEnd: true });
  await setIconSettings(storage, { changedFiles: false });
  await addImported(storage, [], [iconPack("a"), iconPack("b")]);
  await chooseIconPack(storage, "b");
  await removeIconPack(storage, "b");
  const expected = { changedFiles: false, signAtEnd: true };
  expect(await loadState(storage)).toMatchObject({ activeId: "a", iconPackId: null, iconSettings: expected });
  expect(await loadIconSettings(storage)).toEqual(expected);
});

test("icons that are missing or damaged are an error, and not an empty pack", async () => {
  const storage = fakeStorage();
  await addImported(storage, [], [iconPack("a")]);
  await chooseIconPack(storage, "a");
  storage.data[iconsKey("a")] = "bm90IGljb25z";
  await expect(loadIconPack(storage)).rejects.toThrow();
  delete storage.data[iconsKey("a")];
  await expect(loadIconPack(storage)).rejects.toThrow(/missing/);
});

test("the real packs take little space, and have all pictures of their previews", async () => {
  for (const [name, limit] of [["catppuccin-icons", 600_000], ["material-icons", 450_000]] as const) {
    const storage = fakeStorage();
    const { iconPacks } = await importFile(fixture(name));
    const state = await addImported(storage, [], iconPacks);
    expect(JSON.stringify(storage.data).length).toBeLessThan(limit);
    for (const { preview } of state.iconPacks) expect(new Set(preview.map((picture) => picture ?? "none")).size).toBe(4);
    await chooseIconPack(storage, iconPacks[0]!.id);
    expect(await loadIconPack(storage)).toEqual(iconPacks[0]!.pack);
  }
});
