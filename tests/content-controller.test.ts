// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  THEME_STATE_STORAGE_KEY,
  type ThemeStorageArea,
} from "../src/themes/store";
import { installThemeContentScript, type StorageChangeSource, type StorageChangeListener } from "../src/themes/content-controller";
import type { ThemeRecord } from "../src/themes/types";

const controllers: ReturnType<typeof installThemeContentScript>[] = [];

beforeEach(() => {
  document.body.style.backgroundColor = "#ffffff";
  document.body.style.color = "#111111";
});

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.dispose());
  document.head.replaceChildren();
  document.body.replaceChildren();
  document.body.removeAttribute("style");
});

describe("GitHub content theme controller", () => {
  it("injects the selected stylesheet and styles dynamically added code", async () => {
    const theme = createTheme("ocean", "#ffffff", "#111111", "#0000ff");
    const storage = createStorage({ themes: [theme], selectedThemeId: theme.id });
    const changes = createStorageChanges();
    const controller = installAndTrack(storage, changes);

    await controller.ready;
    expect(document.getElementById("github-themebridge-styles")).not.toBeNull();

    const code = document.createElement("code");
    const keyword = document.createElement("span");
    keyword.className = "pl-k";
    keyword.textContent = "const";
    code.append(keyword);
    document.body.append(code);
    await waitForMutation();

    expect(getComputedStyle(keyword).color).toBe("rgb(0, 0, 255)");
  });

  it("updates on local theme changes, ignores other storage areas, and removes styling", async () => {
    const first = createTheme("ocean", "#ffffff", "#111111", "#0000ff");
    const second = createTheme("forest", "#ffffff", "#111111", "#008000");
    const storage = createStorage({ themes: [first, second], selectedThemeId: first.id });
    const changes = createStorageChanges();
    const controller = installAndTrack(storage, changes);
    await controller.ready;

    storage.setState({ themes: [first, second], selectedThemeId: second.id });
    changes.emit({ [THEME_STATE_STORAGE_KEY]: { newValue: storage.state } }, "sync");
    await waitForMutation();
    expect(document.getElementById("github-themebridge-styles")?.textContent).toContain("#0000ff");

    changes.emit({ [THEME_STATE_STORAGE_KEY]: { newValue: storage.state } }, "local");
    await waitForMutation();
    expect(document.getElementById("github-themebridge-styles")?.textContent).toContain("#008000");

    storage.setState({ themes: [first, second], selectedThemeId: null });
    changes.emit({ [THEME_STATE_STORAGE_KEY]: { newValue: storage.state } }, "local");
    await waitForMutation();
    expect(document.getElementById("github-themebridge-styles")).toBeNull();
  });

  it("reattaches the stylesheet after removal and preserves styling through navigation", async () => {
    const theme = createTheme("ocean", "#ffffff", "#111111", "#0000ff");
    const controller = installAndTrack(
      createStorage({ themes: [theme], selectedThemeId: theme.id }),
      createStorageChanges(),
    );
    await controller.ready;

    document.getElementById("github-themebridge-styles")?.remove();
    await waitForMutation();
    expect(document.getElementById("github-themebridge-styles")).not.toBeNull();

    document.dispatchEvent(new Event("turbo:load"));
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(document.getElementById("github-themebridge-styles")).not.toBeNull();
  });
});

function installAndTrack(
  storage: ThemeStorage & ThemeStorageArea,
  changes: StorageChangeSource,
): ReturnType<typeof installThemeContentScript> {
  const controller = installThemeContentScript(document, storage, changes);
  controllers.push(controller);
  return controller;
}

interface ThemeStorage extends ThemeStorageArea {
  state: unknown;
  setState(value: unknown): void;
}

function createStorage(initialState: unknown): ThemeStorage {
  let state = initialState;
  return {
    get state() {
      return state;
    },
    setState(value) {
      state = value;
    },
    async get(key) {
      return { [key]: key === THEME_STATE_STORAGE_KEY ? state : undefined };
    },
    async set(items) {
      state = items[THEME_STATE_STORAGE_KEY];
    },
  };
}

function createStorageChanges(): StorageChangeSource & {
  emit(changes: Record<string, { newValue?: unknown }>, areaName: string): void;
} {
  const listeners = new Set<StorageChangeListener>();
  return {
    addListener(listener) {
      listeners.add(listener);
    },
    removeListener(listener) {
      listeners.delete(listener);
    },
    emit(changes, areaName) {
      listeners.forEach((listener) => listener(changes, areaName));
    },
  };
}

function createTheme(
  id: string,
  background: string,
  foreground: string,
  keyword: string,
): ThemeRecord {
  return {
    id,
    name: id,
    colors: { "editor.background": background, "editor.foreground": foreground },
    tokenRules: [{ scope: "keyword", settings: { foreground: keyword } }],
  };
}

async function waitForMutation(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}
