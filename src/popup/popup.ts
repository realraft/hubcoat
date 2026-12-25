import {
  activateTheme, addFont, addThemes, type GitHubMode, loadGitHubMode, loadState, rebuildCss, removeFont, removeTheme,
  setFont, type State,
} from "../storage";
import { importFile } from "../theme/import";
import { ImportError, type ImportResult, type Theme } from "../theme/types";
import { LAST_COLORS_KEY, POPUP_VARIABLES, popupVariables } from "./colors";
import { type InstalledFont, installedFonts, isInstalled } from "./installed";
import { previewColors } from "./preview";

const storage = chrome.storage.local;

const tabs = [element("themes-tab"), element("font-tab")];
const themeList = element("themes");
const fontList = element("fonts");
const importButton = element<HTMLButtonElement>("import");
const fileInput = element<HTMLInputElement>("file");
const inlineBox = element<HTMLInputElement>("inline");
const ligaturesBox = element<HTMLInputElement>("ligatures");
const addFontButton = element("add-font");
const picker = element("font-picker");
const searchInput = element<HTMLInputElement>("search");
const showAllBox = element<HTMLInputElement>("show-all");
const installedList = element("installed");
const status = element("status");

let githubMode: GitHubMode = "auto";

/** Counts the changes made, to tell which one is the newest. */
let latestChange = 0;

/** The fonts found so far, each with its row, while the page for adding one is open. */
let found: { font: InstalledFont; row: HTMLElement }[] = [];
let searching: AbortController | undefined;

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
importButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) void importTheme(file);
});
inlineBox.addEventListener("change", () => run(() => setFont(storage, { inline: inlineBox.checked })));
ligaturesBox.addEventListener("change", () => run(() => setFont(storage, { ligatures: ligaturesBox.checked })));
addFontButton.addEventListener("click", () => void openPicker());
element("back").addEventListener("click", () => {
  closePicker();
  addFontButton.focus();
});
searchInput.addEventListener("input", filterFonts);
showAllBox.addEventListener("change", filterFonts);
void run(async () => {
  githubMode = await loadGitHubMode(storage);
  await rebuildCss(storage);
  return loadState(storage);
}).finally(() => document.body.classList.remove("loading"));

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

async function openPicker(): Promise<void> {
  element("library").hidden = true;
  picker.hidden = false;
  searchInput.value = "";
  showAllBox.checked = false;
  found = [];
  installedList.replaceChildren();
  installedList.hidden = true;
  showStatus([]);
  searchInput.focus();

  const { signal } = (searching = new AbortController());
  try {
    for await (const fonts of installedFonts()) {
      if (signal.aborted) return;
      const added = fonts.map((font) => ({ font, row: installedRow(font.name) }));
      found.push(...added);
      installedList.append(...added.map(({ row }) => row));
      filterFonts();
    }
    searching = undefined;
    filterFonts();
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    showStatus([{ text: "The fonts on this computer could not be listed.", problem: true }]);
  }
}

function closePicker(): void {
  searching?.abort();
  searching = undefined;
  picker.hidden = true;
  element("library").hidden = false;
  showStatus([]);
}

function filterFonts(): void {
  const text = searchInput.value.trim();
  const matches = found.filter(({ font }) => font.name.toLowerCase().includes(text.toLowerCase()));
  const shown = new Set(showAllBox.checked ? matches : matches.filter(({ font }) => font.fixedWidth));
  for (const entry of found) entry.row.hidden = !shown.has(entry);
  installedList.hidden = shown.size === 0;
  // While fonts are still being added, a match can follow.
  if (shown.size > 0 || searching) showStatus([]);
  else if (matches.length > 0) showStatus([{ text: "No fixed-width font has this name. Show all fonts to see others." }]);
  else showStatus([{ text: "No installed font has this name. Install the font on this computer first, then add it here." }]);
}

function installedRow(name: string): HTMLElement {
  const use = create("button", { type: "button", className: "use" });
  use.append(fontName(name));
  use.addEventListener("click", async () => {
    closePicker();
    const saved = await run(() => addFont(storage, name));
    (fontList.querySelector<HTMLElement>("[aria-pressed=true]") ?? addFontButton).focus();
    if (saved) showStatus([{ text: `Code uses ${name}.` }]);
  });
  const row = create("li");
  row.append(use);
  return row;
}

async function importTheme(file: File): Promise<void> {
  importButton.disabled = true;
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
    importButton.disabled = false;
    // Lets the same file be chosen again.
    fileInput.value = "";
    importButton.focus();
  }
}

/** Makes a change and shows the result, or shows the saved state again and returns false if it fails. */
async function run(change: () => Promise<State>): Promise<boolean> {
  showStatus([]);
  try {
    await renderAfter(change);
    return true;
  } catch (error) {
    let text = errorText(error);
    try {
      await renderAfter(() => loadState(storage));
    } catch (error) {
      console.error(error);
      text = "Your themes and fonts could not be read. Close Hubcoat and open it again.";
    }
    showStatus([{ text, problem: true }]);
    return false;
  }
}

/** Shows the result of a change, unless a newer one is on its way. That one's result includes this one. */
async function renderAfter(change: () => Promise<State>): Promise<void> {
  const number = ++latestChange;
  const state = await change();
  if (number === latestChange) render(state);
}

function render({ themes, activeId, fonts, font }: State): void {
  const focusedId = document.activeElement?.id;
  showColors(themes.find((theme) => theme.id === activeId));
  element("no-themes").hidden = themes.length > 0;
  element("theme-list").hidden = themes.length === 0;
  themeList.replaceChildren(...themes.map((theme, index) => themeRow(theme, index, theme.id === activeId)));
  element("no-fonts").hidden = fonts.length > 0;
  element("font-list").hidden = fonts.length === 0;
  fontList.replaceChildren(...fonts.map((name, index) => fontRow(name, index, name === font.family)));
  inlineBox.checked = font.inline;
  ligaturesBox.checked = font.ligatures;
  inlineBox.disabled = ligaturesBox.disabled = font.family === "";
  if (focusedId) document.getElementById(focusedId)?.focus();
}

/** Without a theme, popup.css has GitHub's own colors, light or dark by color scheme. */
function showColors(theme: Theme | undefined): void {
  const { style } = document.documentElement;
  const variables = theme && popupVariables(theme);
  for (const name of POPUP_VARIABLES) style.setProperty(name, variables?.[name] ?? null);
  style.colorScheme = theme?.type ?? (githubMode === "auto" ? "" : githubMode);
  try {
    localStorage.setItem(LAST_COLORS_KEY, style.cssText);
  } catch (error) {
    // Only costs the next popup its head start.
    console.warn(error);
  }
}

function themeRow(theme: Theme, index: number, active: boolean): HTMLElement {
  return row({
    id: `theme-${index}`,
    name: theme.name,
    content: [
      preview(theme),
      create("span", { className: "name", textContent: theme.name, title: theme.name }),
      create("span", { className: "note", textContent: theme.type === "light" ? "Light" : "Dark" }),
    ],
    active,
    turnOn: () => activateTheme(storage, theme.id),
    turnOff: () => activateTheme(storage, null),
    turnedOff: "GitHub uses its own colors.",
    remove: () => removeTheme(storage, theme.id),
    addButton: importButton,
  });
}

function fontRow(name: string, index: number, active: boolean): HTMLElement {
  return row({
    id: `font-${index}`,
    name,
    content: [fontName(name), create("span", { className: "note", textContent: isInstalled(name) ? "" : "Not installed" })],
    active,
    turnOn: () => setFont(storage, { family: name }),
    turnOff: () => setFont(storage, { family: "" }),
    turnedOff: "Code uses GitHub’s own font.",
    remove: () => removeFont(storage, name),
    addButton: addFontButton,
  });
}

interface Row {
  id: string;
  name: string;
  content: HTMLElement[];
  active: boolean;
  turnOn(): Promise<State>;
  turnOff(): Promise<State>;
  turnedOff: string;
  remove(): Promise<State>;
  /** Gets the focus when the last row is removed. */
  addButton: HTMLElement;
}

/** A theme or font in its list. Clicking it turns it on or off. */
function row({ id, name, content, active, turnOn, turnOff, turnedOff, remove, addButton }: Row): HTMLElement {
  const use = create("button", { type: "button", className: "use", id, ariaPressed: String(active) });
  use.append(...content);
  use.addEventListener("click", async () => {
    const wasOn = use.ariaPressed === "true";
    // Shown before it is saved, so that a quick second click does the opposite of the first.
    for (const other of use.closest("ul")!.querySelectorAll(".use")) other.ariaPressed = String(other === use && !wasOn);
    const saved = await run(wasOn ? turnOff : turnOn);
    if (saved && wasOn) showStatus([{ text: turnedOff }]);
  });

  const removeButton = create("button", { type: "button", id: `remove-${id}`, textContent: "Remove" });
  removeButton.setAttribute("aria-label", `Remove ${name}`);
  removeButton.addEventListener("click", async () => {
    if (!(await run(remove))) return;
    // Focus moves to the row that took this one's place.
    if (!document.getElementById(removeButton.id)) addButton.focus();
    showStatus([{ text: `Removed ${name}.` }]);
  });

  const item = create("li");
  item.append(use, removeButton);
  return item;
}

/** The name written in the font itself, or in the popup's font if it is not installed. */
function fontName(name: string): HTMLElement {
  const label = create("span", { className: "name", textContent: name, title: name });
  label.style.fontFamily = `"${name}", var(--text-font)`;
  return label;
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
