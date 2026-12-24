import { describe, expect, it } from "vitest";
import {
  THEME_STATE_STORAGE_KEY,
  ThemeStore,
  type ThemeStorageArea,
} from "../src/themes/store";
import type { ThemeRecord } from "../src/themes/types";

describe("ThemeStore", () => {
  it("persists the selected theme across store instances", async () => {
    const storage = createStorage();
    const firstStore = new ThemeStore(storage);
    await firstStore.add([createTheme("ocean")]);
    await firstStore.select("ocean");

    const restartedStore = new ThemeStore(storage);

    await expect(restartedStore.getState()).resolves.toEqual({
      themes: [createTheme("ocean")],
      selectedThemeId: "ocean",
    });
  });

  it("clears the active selection when its theme is removed", async () => {
    const store = new ThemeStore(createStorage());
    await store.add([createTheme("ocean"), createTheme("forest")]);
    await store.select("ocean");

    await store.remove("ocean");

    await expect(store.getState()).resolves.toEqual({
      themes: [createTheme("forest")],
      selectedThemeId: null,
    });
  });

  it("rejects selections that do not refer to an imported theme", async () => {
    const store = new ThemeStore(createStorage());

    await expect(store.select("missing")).rejects.toThrow("not available");
  });
});

function createStorage(): ThemeStorageArea {
  let state: Record<string, unknown> = {};
  return {
    async get(key) {
      return { [key]: state[key] };
    },
    async set(items) {
      state = { ...state, ...items };
    },
  };
}

function createTheme(id: string): ThemeRecord {
  return {
    id,
    name: id,
    colors: { "editor.background": "#112233" },
    tokenRules: [],
  };
}
