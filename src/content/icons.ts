import { pictureFor } from "../file-icons/match";
import { type IconPack, pictureUrl } from "../file-icons/pack";
import { FILE_ICON_SELECTOR, listedItem } from "../theme/github";
import { isLight, MODE_ATTRIBUTES } from "./modes";

export interface IconSource {
  read(): Promise<IconPack | null>;
  /** Calls the listener when another pack is in use, or none. */
  onChange(listener: () => void): void;
}

/** Has the number of the picture that an icon shows. */
const PICTURE = "data-hubcoat-icon";
const HIDE_ORIGINAL = `svg[${PICTURE}] > * { display: none !important; }`;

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
  let pack: IconPack | null = null;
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
    for (const rule of [HIDE_ORIGINAL, ...rules.values()]) style.sheet!.insertRule(rule);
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
    const item = icon.matches(FILE_ICON_SELECTOR) ? listedItem(icon) : null;
    const picture = item ? pictureFor(pack!, item, light) : undefined;
    if (picture === undefined) return icon.removeAttribute(PICTURE);
    if (!rules.has(picture)) {
      const url = pictureUrl(pack!.pictures[picture]!);
      const rule = `svg[${PICTURE}="${picture}"] { background: url("${url}") center / contain no-repeat !important; }`;
      rules.set(picture, rule);
      style.sheet!.insertRule(rule);
    }
    if (icon.getAttribute(PICTURE) !== String(picture)) icon.setAttribute(PICTURE, String(picture));
  }

  function use(next: IconPack | null): void {
    observer.disconnect();
    system.removeEventListener("change", showAll);
    style.remove();
    rules.clear();
    pack = next;
    if (!pack) {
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
    let next: IconPack | null = null;
    try {
      next = await source.read();
    } catch (error) {
      console.error("hubcoat could not read the file icons.", error);
    }
    // A change that arrived while reading has started another read.
    if (number === reads && (next || pack)) use(next);
  }

  source.onChange(() => void read());
  return read();
}
