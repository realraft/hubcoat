import type { ThemeRecord } from "./types";

export const THEME_STATE_STORAGE_KEY = "themebridge.themeState";

export interface ThemeState {
  themes: ThemeRecord[];
  selectedThemeId: string | null;
}

export interface ThemeStorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export class ThemeStore {
  constructor(private readonly storage: ThemeStorageArea = chrome.storage.local) {}

  async getState(): Promise<ThemeState> {
    const stored = await this.storage.get(THEME_STATE_STORAGE_KEY);
    const value = stored[THEME_STATE_STORAGE_KEY];

    if (value === undefined) {
      return { themes: [], selectedThemeId: null };
    }

    if (!isThemeState(value)) {
      throw new Error("Saved theme data is invalid. Remove the extension's stored theme data and try again.");
    }

    return value;
  }

  async add(themes: ThemeRecord[]): Promise<void> {
    if (themes.length === 0) {
      throw new Error("No usable themes were provided.");
    }

    const state = await this.getState();
    const ids = new Set(state.themes.map((theme) => theme.id));
    if (themes.some((theme) => ids.has(theme.id))) {
      throw new Error("A theme with the same internal identifier is already imported.");
    }

    await this.save({ ...state, themes: [...state.themes, ...themes] });
  }

  async select(themeId: string | null): Promise<void> {
    const state = await this.getState();
    if (themeId !== null && !state.themes.some((theme) => theme.id === themeId)) {
      throw new Error("The selected theme is not available.");
    }

    await this.save({ ...state, selectedThemeId: themeId });
  }

  async remove(themeId: string): Promise<void> {
    const state = await this.getState();
    if (!state.themes.some((theme) => theme.id === themeId)) {
      throw new Error("The theme to remove is not available.");
    }

    await this.save({
      themes: state.themes.filter((theme) => theme.id !== themeId),
      selectedThemeId: state.selectedThemeId === themeId ? null : state.selectedThemeId,
    });
  }

  private async save(state: ThemeState): Promise<void> {
    await this.storage.set({ [THEME_STATE_STORAGE_KEY]: state });
  }
}

function isThemeState(value: unknown): value is ThemeState {
  if (!isRecord(value) || !Array.isArray(value.themes)) {
    return false;
  }

  if (!value.themes.every(isThemeRecord)) {
    return false;
  }

  if (value.selectedThemeId !== null && typeof value.selectedThemeId !== "string") {
    return false;
  }

  return value.selectedThemeId === null ||
    value.themes.some((theme) => theme.id === value.selectedThemeId);
}

function isThemeRecord(value: unknown): value is ThemeRecord {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isStringMap(value.colors) &&
    Array.isArray(value.tokenRules)
  );
}

function isStringMap(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === "string");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
