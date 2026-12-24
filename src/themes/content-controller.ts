import { generateThemeStyles, type StyleFallbacks } from "./style";
import {
  THEME_STATE_STORAGE_KEY,
  ThemeStore,
  type ThemeStorageArea,
} from "./store";
import type { ThemeRecord } from "./types";

const STYLESHEET_ID = "github-themebridge-styles";

export interface StorageChange {
  newValue?: unknown;
}

export type StorageChangeListener = (
  changes: Record<string, StorageChange>,
  areaName: string,
) => void;

export interface StorageChangeSource {
  addListener(listener: StorageChangeListener): void;
  removeListener(listener: StorageChangeListener): void;
}

export interface ThemeContentController {
  ready: Promise<void>;
  refresh(): Promise<void>;
  dispose(): void;
}

export function installThemeContentScript(
  documentRef: Document,
  storage: ThemeStorageArea,
  storageChanges: StorageChangeSource,
): ThemeContentController {
  const documentRoot = documentRef.documentElement;
  const view = documentRef.defaultView;
  const MutationObserverConstructor = view?.MutationObserver;
  if (!documentRoot || !view || !MutationObserverConstructor) {
    throw new Error("The GitHub document is not ready for theme styling.");
  }

  const store = new ThemeStore(storage);
  const nativeFallbacks = readNativeFallbacks(documentRef);
  let activeTheme: ThemeRecord | null = null;
  let observedHead: HTMLHeadElement | null = null;
  let refreshQueue = Promise.resolve();

  const ensureStylesheet = (): void => {
    const head = documentRef.head;
    if (!activeTheme || !head) {
      return;
    }

    let style = documentRef.getElementById(STYLESHEET_ID);
    if (!style || style.tagName !== "STYLE") {
      style = documentRef.createElement("style");
      style.id = STYLESHEET_ID;
      style.setAttribute("data-themebridge-style", "true");
    }

    style.textContent = generateThemeStyles(activeTheme, nativeFallbacks);
    if (style.parentElement !== head) {
      head.append(style);
    }
  };

  const observer = new MutationObserverConstructor(() => {
    observeCurrentHead();
    ensureStylesheet();
  });

  const observeCurrentHead = (): void => {
    if (documentRef.head === observedHead) {
      return;
    }

    observer.disconnect();
    observer.observe(documentRoot, { childList: true });
    observedHead = documentRef.head;
    if (observedHead) {
      observer.observe(observedHead, { childList: true });
    }
  };

  const refreshState = async (): Promise<void> => {
    const state = await store.getState();
    activeTheme = state.selectedThemeId
      ? state.themes.find((theme) => theme.id === state.selectedThemeId) ?? null
      : null;

    if (state.selectedThemeId && !activeTheme) {
      throw new Error("The selected theme could not be found in local storage.");
    }

    const currentStyle = documentRef.getElementById(STYLESHEET_ID);
    if (!activeTheme) {
      currentStyle?.remove();
      return;
    }

    if (!documentRef.head) {
      throw new Error("GitHub's document head is not available for theme styling.");
    }
    ensureStylesheet();
  };

  const scheduleRefresh = (): Promise<void> => {
    const task = refreshQueue.then(refreshState);
    refreshQueue = task.catch((error: unknown) => reportError(error));
    return task;
  };

  const onStorageChanged: StorageChangeListener = (changes, areaName) => {
    if (areaName === "local" && changes[THEME_STATE_STORAGE_KEY]) {
      void scheduleRefresh().catch((error: unknown) => reportError(error));
    }
  };
  const onNavigation = (): void => ensureStylesheet();

  observer.observe(documentRoot, { childList: true });
  observedHead = documentRef.head;
  if (observedHead) {
    observer.observe(observedHead, { childList: true });
  }
  view.addEventListener("popstate", onNavigation);
  documentRef.addEventListener("turbo:load", onNavigation);
  documentRef.addEventListener("pjax:end", onNavigation);
  storageChanges.addListener(onStorageChanged);

  const ready = scheduleRefresh();

  return {
    ready,
    refresh: scheduleRefresh,
    dispose() {
      observer.disconnect();
      view.removeEventListener("popstate", onNavigation);
      documentRef.removeEventListener("turbo:load", onNavigation);
      documentRef.removeEventListener("pjax:end", onNavigation);
      storageChanges.removeListener(onStorageChanged);
      documentRef.getElementById(STYLESHEET_ID)?.remove();
      activeTheme = null;
    },
  };
}

function readNativeFallbacks(documentRef: Document): StyleFallbacks {
  const view = documentRef.defaultView;
  const body = documentRef.body;
  if (!view || !body) {
    return {};
  }

  const bodyStyle = view.getComputedStyle(body);
  const rootStyle = view.getComputedStyle(documentRef.documentElement);
  const canvasBackground = isTransparent(bodyStyle.backgroundColor)
    ? rootStyle.backgroundColor
    : bodyStyle.backgroundColor;

  return {
    canvasBackground: isTransparent(canvasBackground) ? undefined : canvasBackground,
    textForeground: bodyStyle.color || undefined,
  };
}

function isTransparent(color: string): boolean {
  return /^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/i.test(color);
}

function reportError(error: unknown): void {
  console.error("GitHub ThemeBridge could not update page styling.", error);
}
