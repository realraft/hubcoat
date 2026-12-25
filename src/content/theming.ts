import type { Applied } from "../storage";
import { COLOR_MODE, GITHUB_MODE } from "./modes";

export interface AppliedSource {
  read(): Promise<Applied | null | undefined>;
  onChange(listener: (applied: Applied | null | undefined) => void): void;
}

/** The longest the page may stay hidden while the theme is being read. */
const MAX_HIDDEN_MS = 150;

/**
 * Shows the active theme and code font on the page, from before it is first painted until it is closed.
 * Returns a function that tells GitHub's own color mode, also while a theme overrides it.
 */
export function startTheming(root: HTMLElement, source: AppliedSource): () => string | null {
  const style = document.createElement("style");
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

  const cover = document.createElement("style");
  cover.textContent = ":root { visibility: hidden !important; }";
  root.append(cover);
  const timer = setTimeout(() => cover.remove(), MAX_HIDDEN_MS);

  let changed = false;
  source.onChange((next) => {
    changed = true;
    apply(next);
  });
  source
    .read()
    .then((saved) => {
      // A change that arrived while reading is newer than what was read.
      if (!changed) apply(saved);
    })
    .catch((error: unknown) => console.error("hubcoat could not read the active theme.", error))
    .finally(() => {
      clearTimeout(timer);
      cover.remove();
    });

  return () => (applied?.type ? githubMode : root.getAttribute(COLOR_MODE));
}
