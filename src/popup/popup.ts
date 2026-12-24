import {
  activateTheme, addThemes, loadState, refreshApplied, removeTheme, setFont, type State,
} from "../storage";
import { fontNames } from "../theme/font";
import { importFile } from "../theme/import";
import { previewColors } from "../theme/preview";
import { ImportError, type ImportResult, type Theme } from "../theme/types";
import { isInstalled } from "./installed";

const storage = chrome.storage.local;

const tabs = [element("themes-tab"), element("font-tab")];
const emptyMessage = element("empty");
const library = element("library");
const list = element("themes");
const fileInput = element<HTMLInputElement>("file");
const familyInput = element<HTMLInputElement>("family");
const inlineBox = element<HTMLInputElement>("inline");
const ligaturesBox = element<HTMLInputElement>("ligatures");
const status = element("status");

/** Counts the changes made, to tell which one is the newest. */
let latestChange = 0;

interface Message {
  text: string;
  problem?: boolean;
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", ({ key }) => {
    // With two tabs, both arrows lead to the other one.
    const next = { ArrowLeft: other(tab), ArrowRight: other(tab), Home: tabs[0], End: tabs.at(-1) }[key];
    if (!next) return;
    selectTab(next);
    next.focus();
  });
}
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) void importTheme(file);
});
// Lets Tab reach the other settings right after typing a name.
familyInput.addEventListener("input", () => setFontChosen(familyInput.value.trim() !== ""));
familyInput.addEventListener("change", () => void saveFamily(familyInput.value.trim()));
inlineBox.addEventListener("change", () => run(() => setFont(storage, { inline: inlineBox.checked })));
ligaturesBox.addEventListener("change", () => run(() => setFont(storage, { ligatures: ligaturesBox.checked })));
void run(async () => {
  await refreshApplied(storage);
  return loadState(storage);
});

function other(tab: HTMLElement): HTMLElement {
  return tabs.find((candidate) => candidate !== tab)!;
}

function selectTab(selected: HTMLElement): void {
  if (selected.ariaSelected === "true") return;
  for (const tab of tabs) {
    tab.ariaSelected = String(tab === selected);
    tab.tabIndex = tab === selected ? 0 : -1;
    element(tab.getAttribute("aria-controls")!).hidden = tab !== selected;
  }
  showStatus([]);
}

function setFontChosen(chosen: boolean): void {
  inlineBox.disabled = !chosen;
  ligaturesBox.disabled = !chosen;
}

async function saveFamily(text: string): Promise<void> {
  const names = fontNames(text);
  familyInput.ariaInvalid = String(names === null);
  if (names === null) {
    const rules = "Use only letters, digits, spaces and . _ + & - in names, and commas between them.";
    showStatus([{ text: `This cannot be used as a font name. ${rules}`, problem: true }]);
    return;
  }
  // Text without any name, such as a lone comma, also means GitHub's own font.
  const saved = await run(() => setFont(storage, { family: names.length > 0 ? text : "" }));
  if (saved) showStatus([describeFont(names)]);
}

async function importTheme(file: File): Promise<void> {
  fileInput.disabled = true;
  showStatus([{ text: "Importing…" }]);
  try {
    const result = await importFile(file);
    if (result.imported.length > 0) {
      await renderAfter(() => addThemes(storage, result.imported.map(({ theme }) => theme)));
    }
    showStatus(describe(result));
  } catch (error) {
    showStatus([{ text: errorText(error), problem: true }]);
  } finally {
    fileInput.disabled = false;
    // Lets the same file be chosen again.
    fileInput.value = "";
    fileInput.focus();
  }
}

/** Makes a change and shows the result, or shows the saved state again and returns false if it fails. */
async function run(change: () => Promise<State>): Promise<boolean> {
  showStatus([]);
  try {
    await renderAfter(change);
    return true;
  } catch (error) {
    await renderAfter(() => loadState(storage));
    showStatus([{ text: errorText(error), problem: true }]);
    return false;
  }
}

/** Shows the result of a change, unless a newer one is on its way. That one's result includes this one. */
async function renderAfter(change: () => Promise<State>): Promise<void> {
  const number = ++latestChange;
  const state = await change();
  if (number === latestChange) render(state);
}

function render({ themes, activeId, font }: State): void {
  const focusedId = document.activeElement?.id;
  emptyMessage.hidden = themes.length > 0;
  library.hidden = themes.length === 0;
  list.replaceChildren(...themes.map((theme, index) => themeRow(theme, index, theme.id === activeId)));
  familyInput.value = font.family;
  familyInput.disabled = false;
  familyInput.ariaInvalid = "false";
  inlineBox.checked = font.inline;
  ligaturesBox.checked = font.ligatures;
  setFontChosen(font.family !== "");
  if (focusedId) document.getElementById(focusedId)?.focus();
}

function themeRow(theme: Theme, index: number, active: boolean): HTMLElement {
  const use = create("button", { type: "button", className: "theme", id: `theme-${index}`, ariaPressed: String(active) });
  use.addEventListener("click", async () => {
    const turnOff = use.ariaPressed === "true";
    // Shown before it is saved, so that a quick second click does the opposite of the first.
    for (const other of list.querySelectorAll(".theme")) other.ariaPressed = String(other === use && !turnOff);
    const saved = await run(() => activateTheme(storage, turnOff ? null : theme.id));
    if (saved && turnOff) showStatus([{ text: "GitHub uses its own colors." }]);
  });

  const type = theme.type === "light" ? "Light" : "Dark";
  use.append(
    preview(theme),
    create("span", { className: "name", textContent: theme.name, title: theme.name }),
    create("span", { className: "type", textContent: type }),
  );

  const remove = create("button", { type: "button", id: `remove-${index}`, textContent: "Remove" });
  remove.setAttribute("aria-label", `Remove ${theme.name}`);
  remove.addEventListener("click", async () => {
    const removed = await run(() => removeTheme(storage, theme.id));
    if (!removed) return;
    // Focus moves to the row that took this one's place. After the last row, it goes to importing.
    if (!document.getElementById(remove.id)) fileInput.focus();
    showStatus([{ text: `Removed ${theme.name}.` }]);
  });

  const row = create("li");
  row.append(use, remove);
  return row;
}

/** The theme's page color with dots in its code colors. The name and type already say it in words. */
function preview(theme: Theme): HTMLElement {
  const { page, code } = previewColors(theme);
  const tile = create("span", { className: "preview" });
  tile.setAttribute("aria-hidden", "true");
  tile.style.backgroundColor = page;
  for (const color of code) {
    const dot = create("span");
    dot.style.backgroundColor = color;
    tile.append(dot);
  }
  return tile;
}

function describeFont(names: string[]): Message {
  if (names.length === 0) return { text: "Code uses GitHub’s own font." };
  const used = names.find(isInstalled);
  if (used) return { text: `Code uses ${used}.` };
  const missing = names.length === 1 ? `${names[0]} is not installed` : "None of these fonts is installed";
  return { text: `${missing} on this computer, so code keeps GitHub’s own font.`, problem: true };
}

function describe({ imported, failed }: ImportResult): Message[] {
  const messages: Message[] = [];
  if (imported.length === 1) messages.push({ text: `Imported ${imported[0]!.theme.name}.` });
  if (imported.length > 1) {
    messages.push({ text: `Imported ${imported.length} themes: ${imported.map(({ theme }) => theme.name).join(", ")}.` });
  }
  for (const { theme, skipped, notes } of imported) {
    if (skipped > 0) {
      const values = skipped === 1 ? "1 unusable value was" : `${skipped} unusable values were`;
      messages.push({ text: `${theme.name}: ${values} skipped.` });
    }
    for (const note of notes) messages.push({ text: `${theme.name}: ${note}`, problem: true });
  }
  for (const { name, reason } of failed) messages.push({ text: `${name} was not imported. ${reason}`, problem: true });
  return messages;
}

function errorText(error: unknown): string {
  if (error instanceof ImportError) return error.message;
  console.error(error);
  return "Your changes could not be saved. Nothing was changed.";
}

function showStatus(messages: Message[]): void {
  status.replaceChildren(
    ...messages.map(({ text, problem }) => create("p", { textContent: text, className: problem ? "problem" : "" })),
  );
}

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), properties);
}

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}
