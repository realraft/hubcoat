import { DEFAULT_ICON_SETTINGS, type IconSettings } from "./file-icons/changes";
import { compress, decompress } from "./file-icons/compress";
import { pictureFor } from "./file-icons/match";
import type { IconPack } from "./file-icons/pack";
import { buildCss, CSS_VERSION } from "./theme/css";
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
  /** The theme in use, or null while GitHub uses its own colors. */
  activeId: string | null;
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
  version: number;
}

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

const EMPTY: State = { themes: [], activeId: null, fonts: [], font: NO_FONT, iconPacks: [], iconPackId: null, iconSettings: DEFAULT_ICON_SETTINGS };

export async function loadState(storage: StorageArea): Promise<State> {
  const { state } = await storage.get("state");
  return { ...EMPTY, ...(state as Partial<State> | undefined) };
}

/** Replaces themes and icon packs imported before. The first new one of each kind is used if none of that kind is. */
export async function addImported(storage: StorageArea, themes: Theme[], packs: ImportedIconPack[] = []): Promise<State> {
  const icons = async () => Object.fromEntries(await Promise.all(packs.map(async ({ id, pack }) => [iconsKey(id), await compress(pack)])));
  const change = (state: State): State => ({
    ...state,
    themes: withAdded(state.themes, themes),
    activeId: state.activeId ?? themes[0]?.id ?? null,
    iconPacks: withAdded(state.iconPacks, packs.map(listed)),
    iconPackId: state.iconPackId ?? packs[0]?.id ?? null,
  });
  return update(storage, change, icons);
}

function withAdded<T extends { id: string }>(items: T[], added: T[]): T[] {
  return [...new Map([...items, ...added].map((item) => [item.id, item])).values()];
}

function listed({ id, name, pack }: ImportedIconPack): ListedIconPack {
  const preview = (light: boolean) => PREVIEWED.map((item) => pack.pictures[pictureFor(pack, item, light) ?? -1] ?? null);
  return { id, name, preview: preview(false), ...(pack.light ? { lightPreview: preview(true) } : {}) };
}

/** Null stands for GitHub's own colors. */
export async function activateTheme(storage: StorageArea, id: string | null): Promise<State> {
  return update(storage, (state) => ({ ...state, activeId: id }));
}

export async function removeTheme(storage: StorageArea, id: string): Promise<State> {
  return update(storage, (state) => ({
    ...state,
    themes: state.themes.filter((theme) => theme.id !== id),
    activeId: state.activeId === id ? null : state.activeId,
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
  // Afterwards, so that a pack is never in the list without its icons.
  await storage.remove(iconsKey(id));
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

/** Builds the saved CSS again if another version of the extension made it. */
export async function rebuildCss(storage: StorageArea): Promise<void> {
  const { applied } = await storage.get(APPLIED_KEY);
  if (applied && (applied as Applied).version !== CSS_VERSION) await update(storage, (state) => state);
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
  const active = state.themes.find((theme) => theme.id === state.activeId) ?? null;
  const css = buildCss(active, state.font);
  const applied: Applied | null = css ? { css, type: active?.type ?? null, version: CSS_VERSION } : null;
  // Saved in one step, so a failure cannot leave them out of step with each other.
  await storage.set({ ...others, state, [APPLIED_KEY]: applied, [ICON_PACK_KEY]: state.iconPackId, [ICON_SETTINGS_KEY]: state.iconSettings });
  return state;
}
