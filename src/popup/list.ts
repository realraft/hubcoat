import { create } from "./elements";

/** Lets the arrow keys move through the list, so that Tab only stops at it once. */
export function addKeyboard(list: HTMLElement): void {
  // Otherwise Firefox makes a list that scrolls a stop of its own.
  list.tabIndex = -1;
  list.addEventListener("keydown", moveInList);
  list.addEventListener("focusin", ({ target }) => {
    // A click between the rows gives it to the list itself.
    if (target !== list) setStop(list, target as HTMLElement);
  });
  // Coming back starts at the item in use again.
  list.addEventListener("focusout", ({ relatedTarget }) => {
    if (!list.contains(relatedTarget as Node | null)) setStop(list);
  });
}

/** Makes one button the only one in the list that Tab stops at: the item in use, or the first one. */
export function setStop(list: HTMLElement, stop = list.querySelector<HTMLElement>("[aria-current=true]") ?? list.querySelector<HTMLElement>("li:not([hidden]) .use")): void {
  for (const button of list.querySelectorAll<HTMLElement>('[tabindex="0"]')) button.tabIndex = -1;
  if (stop) stop.tabIndex = 0;
}

/** Up, Down, Home and End move between the items, and Right and Left between an item and its button for removing it. */
function moveInList(event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const row = (event.target as HTMLElement).closest("li");
  if (!row) return;
  const rows = [...(event.currentTarget as HTMLElement).querySelectorAll("li:not([hidden])")];
  const at = rows.indexOf(row);
  const targets = new Map([
    ["ArrowUp", rows[at - 1]?.querySelector(".use")],
    ["ArrowDown", rows[at + 1]?.querySelector(".use")],
    ["Home", rows[0]?.querySelector(".use")],
    ["End", rows.at(-1)?.querySelector(".use")],
    ["ArrowLeft", row.querySelector(".use")],
    ["ArrowRight", row.querySelector(".remove")],
  ]);
  if (!targets.has(event.key)) return;
  // Otherwise the list scrolls as well.
  event.preventDefault();
  const target = targets.get(event.key) as HTMLElement | null | undefined;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "nearest" });
}

/** Screen readers would stop at the row itself as well, before the buttons in it. */
export function listRow(...buttons: HTMLElement[]): HTMLElement {
  const item = create("li", { role: "none" });
  item.append(...buttons);
  return item;
}

/** Screen readers get one label instead of the parts, because they would stop at each of them. */
export function useButton(content: HTMLElement[], properties: Partial<HTMLButtonElement> = {}): HTMLButtonElement {
  const texts = content.flatMap((part) => [...part.childNodes]).map((node) => node.textContent!.trim());
  for (const part of content) part.ariaHidden = "true";
  const button = create("button", { type: "button", className: "use", tabIndex: -1, ariaLabel: texts.filter(Boolean).join(", "), ...properties });
  // The spaces cannot be seen, but tell voice control where the words end.
  button.append(...content.flatMap((part, index) => (index === 0 ? [part] : [" ", part])));
  return button;
}

export function itemName(name: string): HTMLElement {
  return create("span", { className: "name", textContent: name, title: name, dir: "auto" });
}

/** The name written in the font itself, or in the popup's font if it is not installed. */
export function fontName(name: string): HTMLElement {
  const label = itemName(name);
  label.style.fontFamily = `"${name}", var(--text-font)`;
  return label;
}
