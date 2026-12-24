import { buildCss, CSS_VERSION } from "./theme/css";
import type { Theme, ThemeType } from "./theme/types";

export interface State {
  themes: Theme[];
  activeId: string | null;
  enabled: boolean;
}

/** What GitHub pages need: finished CSS, so that they can show it without any further work. */
export interface Applied {
  css: string;
  type: ThemeType;
  version: number;
}

export type StorageArea = Pick<chrome.storage.StorageArea, "get" | "set">;

export const APPLIED_KEY = "applied";

const EMPTY: State = { themes: [], activeId: null, enabled: true };

export async function loadState(storage: StorageArea): Promise<State> {
  const { state } = await storage.get("state");
  return { ...EMPTY, ...(state as Partial<State> | undefined) };
}

/** Replaces themes imported before. The first new theme becomes active if none is. */
export async function addThemes(storage: StorageArea, added: Theme[]): Promise<State> {
  return update(storage, (state) => {
    const themes = new Map([...state.themes, ...added].map((theme) => [theme.id, theme]));
    const activeId = state.activeId ?? (state.enabled ? (added[0]?.id ?? null) : null);
    return { ...state, themes: [...themes.values()], activeId };
  });
}

/** Choosing a theme also turns theming on. */
export async function activateTheme(storage: StorageArea, id: string): Promise<State> {
  return update(storage, (state) => ({ ...state, activeId: id, enabled: true }));
}

export async function setEnabled(storage: StorageArea, enabled: boolean): Promise<State> {
  return update(storage, (state) => ({ ...state, enabled }));
}

export async function removeTheme(storage: StorageArea, id: string): Promise<State> {
  return update(storage, (state) => ({
    ...state,
    themes: state.themes.filter((theme) => theme.id !== id),
    activeId: state.activeId === id ? null : state.activeId,
  }));
}

/** Rebuilds the saved CSS if it was made by a different version of the extension. */
export async function refreshApplied(storage: StorageArea): Promise<void> {
  const { applied } = await storage.get(APPLIED_KEY);
  if (applied && (applied as Applied).version !== CSS_VERSION) await update(storage, (state) => state);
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
  const active = state.enabled && state.themes.find((theme) => theme.id === state.activeId);
  const applied: Applied | null = active
    ? { css: buildCss(active), type: active.type, version: CSS_VERSION }
    : null;
  // Saved in one step, so a failure cannot leave the two out of step with each other.
  await storage.set({ state, [APPLIED_KEY]: applied });
  return state;
}
