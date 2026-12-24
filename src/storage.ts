import { buildCss, CSS_VERSION } from "./theme/css";
import { type FontSettings, isFontName, NO_FONT } from "./theme/font";
import type { Theme, ThemeType } from "./theme/types";

export interface State {
  themes: Theme[];
  /** The theme in use, or null while GitHub uses its own colors. */
  activeId: string | null;
  /** The names of the fonts that the user added. */
  fonts: string[];
  font: FontSettings;
}

/** What GitHub pages need: finished CSS, so that they can show it without any further work. */
export interface Applied {
  css: string;
  /** Empty when there is only a font, so that GitHub keeps its own light or dark appearance. */
  type: ThemeType | null;
  version: number;
}

export type StorageArea = Pick<chrome.storage.StorageArea, "get" | "set">;

export const APPLIED_KEY = "applied";

/** Whether the user's GitHub is light, dark, or follows the operating system. Saved by GitHub's pages. */
export type GitHubMode = "light" | "dark" | "auto";

const GITHUB_MODE_KEY = "githubMode";

const EMPTY: State = { themes: [], activeId: null, fonts: [], font: NO_FONT };

export async function loadState(storage: StorageArea): Promise<State> {
  const { state } = await storage.get("state");
  // Earlier versions had a separate setting for turning the active theme off.
  const { enabled = true, ...saved } = (state ?? {}) as Partial<State> & { enabled?: boolean };
  return { ...EMPTY, ...saved, ...(!enabled && { activeId: null }) };
}

/** Replaces themes imported before. The first new theme becomes active if none is. */
export async function addThemes(storage: StorageArea, added: Theme[]): Promise<State> {
  return update(storage, (state) => {
    const themes = new Map([...state.themes, ...added].map((theme) => [theme.id, theme]));
    const activeId = state.activeId ?? added[0]?.id ?? null;
    return { ...state, themes: [...themes.values()], activeId };
  });
}

/** Null turns theming off. */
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

/** Brings what an earlier version of the extension saved up to date. */
export async function upgrade(storage: StorageArea, isInstalled: (font: string) => boolean): Promise<void> {
  const { state } = await storage.get("state");
  const { font, fonts } = (state ?? {}) as Partial<State>;
  // The font used to be typed, and could be a list as in VS Code's "editor.fontFamily".
  if (font && !fonts) {
    const typed = font.family.split(",").map((name) => name.trim().replace(/^(["'])(.*)\1$/, "$2").trim());
    const family = typed.find((name) => isFontName(name) && isInstalled(name)) ?? "";
    await update(storage, (state) => ({ ...state, fonts: family ? [family] : [], font: { ...state.font, family } }));
    return;
  }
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

let lastUpdate: Promise<unknown> = Promise.resolve();

/** Changes are made one at a time, because one that starts before another is saved would undo it. */
function update(storage: StorageArea, change: (state: State) => State): Promise<State> {
  const result = lastUpdate.then(() => save(storage, change));
  lastUpdate = result.catch(() => {});
  return result;
}

async function save(storage: StorageArea, change: (state: State) => State): Promise<State> {
  const state = change(await loadState(storage));
  const active = state.themes.find((theme) => theme.id === state.activeId) ?? null;
  const css = buildCss(active, state.font);
  const applied: Applied | null = css ? { css, type: active?.type ?? null, version: CSS_VERSION } : null;
  // Saved in one step, so a failure cannot leave the two out of step with each other.
  await storage.set({ state, [APPLIED_KEY]: applied });
  return state;
}
