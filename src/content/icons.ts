import { type IconSettings, signStyle } from "../file-icons/changes";
import { pictureFor } from "../file-icons/match";
import type { IconPack } from "../file-icons/pack";
import { pictureUrl } from "../file-icons/picture";
import { CHANGED_FILE_ICONS, FILE_ICON_SELECTOR, isChangedFile, isLight, listedItem, MODE_ATTRIBUTES } from "../theme/github";

export interface ShownIcons {
  pack: IconPack;
  settings: IconSettings;
}

export interface IconSource {
  read(): Promise<ShownIcons | null>;
  /** Calls the listener when another pack is in use, or none, or when the settings change. */
  onChange(listener: () => void): void;
}

/** Has the number of the picture that an icon shows. */
const PICTURE = "data-hubcoat-icon";
const changedFileIcons = Object.keys(CHANGED_FILE_ICONS) as (keyof typeof CHANGED_FILE_ICONS)[];
const HIDE_ORIGINAL = `svg[${PICTURE}] > * { display: none !important; }`;

/** The signs for changed files. Drawn with styles only, because more elements could trip up GitHub's scripts. */
function signRules({ signAtEnd }: IconSettings): string[] {
  return changedFileIcons.flatMap((name) => {
    const sign = `[role="treeitem"] :has(> ${signAtEnd ? "* > " : ""}svg.${name}[${PICTURE}])::after`;
    return [
      `${sign} { content: ""; align-self: center; margin-left: ${signAtEnd ? "auto" : "4px"}; ${signStyle(name)} }`,
      // The theme's color may not be seen on the system's background.
      `@media (forced-colors: active) { ${sign} { background: CanvasText !important; } }`,
    ];
  });
}

/**
 * Shows the icon pack in use on the page until it is closed. GitHub's own icon elements stay where they are and get the
 * picture as their background, because GitHub's scripts fail when their elements are replaced.
 * The result is ready when the pack has been read and is shown.
 */
export function startIcons(root: HTMLElement, source: IconSource): Promise<void> {
  const style = document.createElement("style");
  const system = matchMedia("(prefers-color-scheme: light)");
  /** The rules for the pictures used so far. The rest of the pack stays out of the page. */
  const rules = new Map<number, string>();
  let shown: ShownIcons | null = null;
  let light = false;

  // Runs before the page is painted again, so new rows never show GitHub's icon first.
  const observer = new MutationObserver((records) => {
    if (style.parentNode !== root) addStyle();
    if (light !== isLight(root, system.matches)) return showAll();
    for (const { type, target, attributeName, addedNodes } of records) {
      if (type === "childList") {
        for (const node of addedNodes) if (node instanceof Element) showIn(node);
      } else if (attributeName === "class") {
        if ((target as Element).tagName === "svg") show(target as Element);
      } else if (target !== root) {
        // A row that GitHub uses again for another file. Its link and its icon can be next to each other.
        showIn((target as Element).closest("tr") ?? (target as Element));
      }
    }
  });

  function addStyle(): void {
    root.append(style);
    // Rules do not survive being taken off the page.
    for (const rule of [HIDE_ORIGINAL, ...signRules(shown!.settings), ...rules.values()]) style.sheet!.insertRule(rule);
  }

  function showAll(): void {
    light = isLight(root, system.matches);
    showIn(root);
  }

  function showIn(element: Element): void {
    if (element.matches(FILE_ICON_SELECTOR)) show(element);
    else for (const icon of element.querySelectorAll(FILE_ICON_SELECTOR)) show(icon);
  }

  function show(icon: Element): void {
    const { pack, settings } = shown!;
    const wanted = icon.matches(FILE_ICON_SELECTOR) && (settings.changedFiles || !isChangedFile(icon));
    const item = wanted ? listedItem(icon) : null;
    const picture = item ? pictureFor(pack, item, light) : undefined;
    if (picture === undefined) return icon.removeAttribute(PICTURE);
    if (!rules.has(picture)) {
      const url = pictureUrl(pack.pictures[picture]!);
      const rule = `svg[${PICTURE}="${picture}"] { background: url("${url}") center / contain no-repeat !important; }`;
      rules.set(picture, rule);
      style.sheet!.insertRule(rule);
    }
    if (icon.getAttribute(PICTURE) !== String(picture)) icon.setAttribute(PICTURE, String(picture));
  }

  function use(next: ShownIcons | null): void {
    observer.disconnect();
    system.removeEventListener("change", showAll);
    style.remove();
    rules.clear();
    shown = next;
    if (!shown) {
      for (const icon of root.querySelectorAll(`[${PICTURE}]`)) icon.removeAttribute(PICTURE);
      return;
    }
    addStyle();
    showAll();
    system.addEventListener("change", showAll);
    observer.observe(root, {
      childList: true, subtree: true, attributeFilter: ["class", "href", "id", ...MODE_ATTRIBUTES],
    });
  }

  let reads = 0;
  async function read(): Promise<void> {
    const number = ++reads;
    let next: ShownIcons | null = null;
    try {
      next = await source.read();
    } catch (error) {
      console.error("hubcoat could not read the file icons.", error);
    }
    // A change that arrived while reading has started another read.
    if (number === reads && (next || shown)) use(next);
  }

  // The page can arrive in parts, with an icon in one and its name, or the rest of it, in the next.
  document.addEventListener("DOMContentLoaded", () => {
    if (shown) showAll();
  });
  source.onChange(() => void read());
  return read();
}
