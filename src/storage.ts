import { DEFAULT_ICON_SETTINGS, type IconSettings } from "./file-icons/changes";
import { compress, decompress } from "./file-icons/compress";
import { pictureFor } from "./file-icons/match";
import type { IconPack } from "./file-icons/pack";
import { buildCss } from "./theme/css";
import { type FontSettings, NO_FONT } from "./theme/font";
import type { ImportedIconPack, Theme, ThemeType } from "./theme/types";

/** An icon pack in the list. Its icons are saved separately, because they are much larger than all the rest. */
export interface ListedIconPack {
  id: string;
  name: string;
  /** Its pictures for PREVIEWED. Null where it has none. */
  preview: (string | null)[];
  /** The same for light pages, if the pack has icons for them. */
  lightPreview?: (string | null)[];
}

/** What the preview of a pack shows: a folder, and types of files that practically every pack knows. */
const PREVIEWED = [{ path: "a", folder: true }, ...["a.js", "a.json", "a.md"].map((path) => ({ path, folder: false }))];

export interface State {
  themes: Theme[];
  /** The theme in use while `followSystem` is off, or null while GitHub uses its own colors. */
  activeId: string | null;
  /** The last light and the last dark theme that were chosen. The one in use is always one of them. */
  lightId: string | null;
  darkId: string | null;
  /** Whether the light one is used while the system is light, and the dark one while it is dark. */
  followSystem: boolean;
  /** The names of the fonts that the user added. */
  fonts: string[];
  font: FontSettings;
  iconPacks: ListedIconPack[];
  /** The icon pack in use, or null while GitHub uses its own icons. */
  iconPackId: string | null;
  iconSettings: IconSettings;
}

/** What GitHub pages need: finished CSS, so that they can show it without any further work. */
export interface Applied {
  css: string;
  /** Null when there is only a font, so that GitHub keeps its own light or dark appearance. */
  type: ThemeType | null;
}

/** What is saved for GitHub's pages. While the theme follows the system, it has one for each mode. */
export type SavedApplied = Applied | { light: Applied | null; dark: Applied | null } | null | undefined;

export type StorageArea = Pick<chrome.storage.StorageArea, "get" | "set" | "remove">;

export const APPLIED_KEY = "applied";

/** Has the id of the icon pack in use, for GitHub's pages. */
export const ICON_PACK_KEY = "iconPackId";
export const ICON_SETTINGS_KEY = "iconSettings";

/** Where the icons of a pack are saved. */
export const iconsKey = (id: string) => `icons:${id}`;

/** Whether the user's GitHub is light, dark, or follows the operating system. Saved by GitHub's pages. */
export type GitHubMode = "light" | "dark" | "auto";

const GITHUB_MODE_KEY = "githubMode";

const EMPTY: State = {
  themes: [], activeId: null, lightId: null, darkId: null, followSystem: false,
  fonts: [], font: NO_FONT, iconPacks: [], iconPackId: null, iconSettings: DEFAULT_ICON_SETTINGS,
};

export async function loadState(storage: StorageArea): Promise<State> {
  const { state } = await storage.get("state");
  const loaded = { ...EMPTY, ...(state as Partial<State> | undefined) };
  // Saved before the last theme of each kind was.
  const active = loaded.themes.find((theme) => theme.id === loaded.activeId);
  return active ? { ...loaded, ...chosen(active) } : loaded;
}

const chosen = ({ id, type }: Theme) => (type === "light" ? { lightId: id } : { darkId: id });

/** The theme that GitHub shows while the system is in this mode, if any. */
export function shownTheme({ themes, activeId, lightId, darkId, followSystem }: State, system: ThemeType): Theme | undefined {
  const id = followSystem ? { light: lightId, dark: darkId }[system] : activeId;
  return themes.find((theme) => theme.id === id);
}

/** What GitHub's pages show while the system is in this mode. */
export function appliedIn(system: ThemeType, saved: SavedApplied): Applied | null | undefined {
  return saved && "light" in saved ? saved[system] : saved;
}

/** Replaces themes and icon packs imported before. The first new one of each kind is used if none of that kind is. */
export async function addImported(storage: StorageArea, themes: Theme[], packs: ImportedIconPack[] = []): Promise<State> {
  const icons = async () => Object.fromEntries(await Promise.all(packs.map(async ({ id, pack }) => [iconsKey(id), await compress(pack)])));
  const change = (old: State): State => {
    const state = withThemes(old, withAdded(old.themes, themes));
    return {
      ...state,
      ...(inUse(state) ? {} : firstOf(themes)),
      iconPacks: withAdded(state.iconPacks, packs.map(listed)),
      iconPackId: state.iconPackId ?? packs[0]?.id ?? null,
    };
  };
  return update(storage, change, icons);
}

/** A theme can come back dark instead of light, or the other way around. Then it is no longer used for its old mode. */
function withThemes(old: State, themes: Theme[]): State {
  const ofType = (id: string | null, type: ThemeType) => (themes.some((theme) => theme.id === id && theme.type === type) ? id : null);
  const state = { ...old, themes, lightId: ofType(old.lightId, "light"), darkId: ofType(old.darkId, "dark") };
  const active = themes.find(({ id }) => id === old.activeId);
  if (!active || active.id === state.lightId || active.id === state.darkId) return state;
  // While the system decides, the other mode keeps its own theme.
  return old.followSystem ? { ...state, activeId: null } : { ...state, ...chosen(active) };
}

const inUse = ({ activeId, lightId, darkId, followSystem }: State) => (followSystem ? lightId ?? darkId : activeId) !== null;

/** The first theme is used, and the first of the other kind is ready for when the user wants to switch with the system. */
function firstOf(themes: Theme[]): Partial<State> {
  const other = themes.find(({ type }) => type !== themes[0]!.type);
  return { ...(themes[0] && { activeId: themes[0].id, ...chosen(themes[0]) }), ...(other && chosen(other)) };
}

function withAdded<T extends { id: string }>(items: T[], added: T[]): T[] {
  return [...new Map([...items, ...added].map((item) => [item.id, item])).values()];
}

function listed({ id, name, pack }: ImportedIconPack): ListedIconPack {
  const preview = (light: boolean) => PREVIEWED.map((item) => pack.pictures[pictureFor(pack, item, light) ?? -1] ?? null);
  return { id, name, preview: preview(false), ...(pack.light ? { lightPreview: preview(true) } : {}) };
}

/** Null stands for GitHub's own colors, in both modes. */
export async function activateTheme(storage: StorageArea, id: string | null): Promise<State> {
  return update(storage, (state) => {
    const theme = state.themes.find((theme) => theme.id === id);
    return { ...state, ...(theme ? { activeId: id, ...chosen(theme) } : { activeId: null, lightId: null, darkId: null }) };
  });
}

/** When it is turned off, what GitHub shows at that moment stays. */
export async function setFollowSystem(storage: StorageArea, followSystem: boolean, system: ThemeType): Promise<State> {
  return update(storage, (state) => ({ ...state, activeId: shownTheme(state, system)?.id ?? null, followSystem }));
}

export async function removeTheme(storage: StorageArea, id: string): Promise<State> {
  return update(storage, (state) => ({
    ...state,
    themes: state.themes.filter((theme) => theme.id !== id),
    activeId: state.activeId === id ? null : state.activeId,
    lightId: state.lightId === id ? null : state.lightId,
    darkId: state.darkId === id ? null : state.darkId,
  }));
}

export async function setFont(storage: StorageArea, change: Partial<FontSettings>): Promise<State> {
  return update(storage, (state) => ({ ...state, font: { ...state.font, ...change } }));
}

/** Adds a font to the list, unless it is already there, and uses it. */
export async function addFont(storage: StorageArea, name: string): Promise<State> {
  return update(storage, (state) => ({
    ...state,
    fonts: state.fonts.includes(name) ? state.fonts : [...state.fonts, name],
    font: { ...state.font, family: name },
  }));
}

export async function removeFont(storage: StorageArea, name: string): Promise<State> {
  return update(storage, (state) => ({
    ...state,
    fonts: state.fonts.filter((font) => font !== name),
    font: { ...state.font, family: state.font.family === name ? "" : state.font.family },
  }));
}

/** Null stands for GitHub's own icons. */
export async function chooseIconPack(storage: StorageArea, id: string | null): Promise<State> {
  return update(storage, (state) => ({ ...state, iconPackId: id }));
}

export async function removeIconPack(storage: StorageArea, id: string): Promise<State> {
  const state = await update(storage, (state) => ({
    ...state,
    iconPacks: state.iconPacks.filter((pack) => pack.id !== id),
    iconPackId: state.iconPackId === id ? null : state.iconPackId,
  }));
  // Afterwards, so that a pack is never in the list without its icons. If this fails, they only take up room.
  await storage.remove(iconsKey(id)).catch((error: unknown) => console.error(error));
  return state;
}

export async function setIconSettings(storage: StorageArea, change: Partial<IconSettings>): Promise<State> {
  return update(storage, (state) => ({ ...state, iconSettings: { ...state.iconSettings, ...change } }));
}

export async function loadIconSettings(storage: Pick<StorageArea, "get">): Promise<IconSettings> {
  return ((await storage.get(ICON_SETTINGS_KEY))[ICON_SETTINGS_KEY] as IconSettings | undefined) ?? DEFAULT_ICON_SETTINGS;
}

/** The icons of the pack in use. Null while GitHub uses its own. */
export async function loadIconPack(storage: Pick<StorageArea, "get">): Promise<IconPack | null> {
  const id = (await storage.get(ICON_PACK_KEY))[ICON_PACK_KEY] as string | null | undefined;
  if (!id) return null;
  const icons = (await storage.get(iconsKey(id)))[iconsKey(id)] as string | undefined;
  if (icons === undefined) throw new Error("The icons of the pack in use are missing.");
  return (await decompress(icons)) as IconPack;
}

/** Saves the CSS again if this version of the extension builds it differently. */
export async function rebuildCss(storage: StorageArea): Promise<void> {
  const { state } = await storage.get("state");
  if (!state) return;
  const saved = (await storage.get(APPLIED_KEY))[APPLIED_KEY] as SavedApplied;
  const current = appliedTo(await loadState(storage));
  const same = (["light", "dark"] as const).every((system) => {
    const [before, now] = [appliedIn(system, saved), appliedIn(system, current)];
    return before?.css === now?.css && before?.type === now?.type;
  });
  if (!same) await update(storage, (state) => state);
}

export async function loadGitHubMode(storage: StorageArea): Promise<GitHubMode> {
  return ((await storage.get(GITHUB_MODE_KEY))[GITHUB_MODE_KEY] as GitHubMode | undefined) ?? "auto";
}

export async function saveGitHubMode(storage: StorageArea, mode: string | null): Promise<void> {
  if (mode !== "light" && mode !== "dark" && mode !== "auto") return;
  if ((await loadGitHubMode(storage)) !== mode) await storage.set({ [GITHUB_MODE_KEY]: mode });
}

/** What to save together with a change. Prepared when it is the change's turn, so that later ones still come after it. */
type More = () => Promise<Record<string, unknown>>;

let lastUpdate: Promise<unknown> = Promise.resolve();

/** Changes are made one at a time, because one that starts before another is saved would undo it. */
function update(storage: StorageArea, change: (state: State) => State, more?: More): Promise<State> {
  const result = lastUpdate.then(() => save(storage, change, more));
  lastUpdate = result.catch(() => {});
  return result;
}

async function save(storage: StorageArea, change: (state: State) => State, more?: More): Promise<State> {
  const others = await more?.();
  const state = change(await loadState(storage));
  // Saved in one step, so a failure cannot leave them out of step with each other.
  await storage.set({ ...others, state, [APPLIED_KEY]: appliedTo(state), [ICON_PACK_KEY]: state.iconPackId, [ICON_SETTINGS_KEY]: state.iconSettings });
  return state;
}

function appliedTo(state: State): Exclude<SavedApplied, undefined> {
  const build = (system: ThemeType): Applied | null => {
    const theme = shownTheme(state, system) ?? null;
    const css = buildCss(theme, state.font);
    return css ? { css, type: theme?.type ?? null } : null;
  };
  return state.followSystem ? { light: build("light"), dark: build("dark") } : build("light");
}
