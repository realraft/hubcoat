import { type Applied, appliedIn, type SavedApplied } from "../storage";
import { COLOR_MODE, GITHUB_MODE } from "../theme/github";

export interface AppliedSource {
  read(): Promise<SavedApplied>;
  onChange(listener: (saved: SavedApplied) => void): void;
}

/**
 * Shows the active theme and code font on the page until it is closed. They are ready when they have been read and are shown.
 * If the user has chosen that, the theme changes with the operating system. The other result tells GitHub's own color mode, also while a theme overrides it.
 */
export function startTheming(root: HTMLElement, source: AppliedSource): { ready: Promise<void>; githubMode(): string | null } {
  const style = document.createElement("style");
  const system = matchMedia("(prefers-color-scheme: dark)");
  let saved: SavedApplied;
  let applied: Applied | null | undefined;
  let githubMode: string | null = null;

  // GitHub can replace the page's contents or change its color mode while moving between pages.
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.type === "attributes")) githubMode = root.getAttribute(COLOR_MODE);
    show();
  });

  function show(): void {
    if (!applied) return;
    // Outside <head>, because GitHub removes styles it does not recognize from there.
    if (style.parentNode !== root) root.append(style);
    if (applied.type) {
      if (root.getAttribute(COLOR_MODE) !== applied.type) root.setAttribute(COLOR_MODE, applied.type);
      // Tells the stylesheet which of the user's two GitHub themes would be shown.
      root.setAttribute(GITHUB_MODE, githubMode ?? "");
    }
    observer.observe(root, { childList: true, attributeFilter: [COLOR_MODE] });
    // Forget the changes made here, so that the observer only sees GitHub's.
    observer.takeRecords();
  }

  function apply(next: Applied | null | undefined): void {
    // A font alone leaves GitHub's color mode as it is.
    if (next?.type && !applied?.type) githubMode = root.getAttribute(COLOR_MODE);
    if (!next?.type && applied?.type) restoreMode();
    if (next) {
      applied = next;
      style.textContent = next.css;
      show();
    } else if (applied) {
      applied = null;
      observer.disconnect();
      style.remove();
    }
  }

  function restoreMode(): void {
    root.removeAttribute(GITHUB_MODE);
    if (githubMode === null) root.removeAttribute(COLOR_MODE);
    else root.setAttribute(COLOR_MODE, githubMode);
  }

  function applySaved(): void {
    const next = appliedIn(system.matches ? "dark" : "light", saved);
    if (next?.css !== applied?.css || next?.type !== applied?.type) apply(next);
  }

  let changed = false;
  source.onChange((next) => {
    changed = true;
    saved = next;
    applySaved();
  });
  system.addEventListener("change", applySaved);
  const ready = source
    .read()
    .then((read) => {
      // A change that arrived while reading is newer than what was read.
      if (changed) return;
      saved = read;
      applySaved();
    })
    .catch((error: unknown) => console.error("hubcoat could not read the active theme.", error));

  return { ready, githubMode: () => (applied?.type ? githubMode : root.getAttribute(COLOR_MODE)) };
}
