import { browser } from "#browser";
import { type IconSettings, signStyle } from "../file-icons/changes";
import { pictureUrl } from "../file-icons/picture";
import {
  activateTheme, addFont, addImported, chooseIconPack, type GitHubMode, type ListedIconPack, loadGitHubMode, loadLatestState, loadState, rebuildCss,
  removeFont, removeIconPack, removeTheme, setFollowSystem, setFont, setIconSettings, shownTheme, type State,
} from "../storage";
import type { FontSettings } from "../theme/font";
import { GITHUB_CODE_FONTS } from "../theme/github";
import { importFile } from "../theme/import";
import { ImportError, type ImportResult, type Theme, type ThemeType } from "../theme/types";
import { LAST_COLORS_KEYS, popupVariables, SYSTEM_IS_DARK, systemMode } from "./colors";
import { create, element } from "./elements";
import { hideFontPicker, setAddedFonts, showFontPicker } from "./font-picker";
import { firstInstalled, hasLigatures, isInstalled } from "./installed";
import { addKeyboard, fontName, itemName, listRow, setStop, useButton } from "./list";
import { GITHUB_PREVIEW, type Preview, previewColors, tokenStyles } from "./preview";

const storage = chrome.storage.local;

const themesTab = element("themes-tab");
const iconsTab = element("icons-tab");
const fontsTab = element("fonts-tab");
const tabs = [themesTab, iconsTab, fontsTab];
const themeList = element("themes");
const fontList = element("fonts");
const iconPackList = element("icon-packs");
const importButton = element<HTMLButtonElement>("import");
const fileInput = element<HTMLInputElement>("file");
const followSystemBox = element<HTMLInputElement>("follow-system");
const inlineBox = element<HTMLInputElement>("inline");
const ligaturesBox = element<HTMLInputElement>("ligatures");
const changedFilesBox = element<HTMLInputElement>("changed-files");
const signAtEndBox = element<HTMLInputElement>("sign-at-end");
const sample = element("sample");
const addFontButton = element("add-font");
const message = element("message");
const status = element("status");
const announcement = element("announcement");

/** Reaches the copies of this page that are open elsewhere, such as in a tab, but not this one. */
const otherCopies = new BroadcastChannel("changes");

let importing = false;
/** Whether the page for adding a font covers the tabs. */
let addingFont = false;
let githubMode: GitHubMode = "auto";
/** What the popup shows. */
let rendered: State | undefined;

/** Counts the changes made, to tell which one is the newest. */
let latestChange = 0;

interface Message {
  text: string;
  problem?: boolean;
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", ({ key }) => {
    const at = tabs.indexOf(tab);
    const next = { ArrowLeft: tabs.at(at - 1), ArrowRight: tabs[(at + 1) % tabs.length], Home: tabs[0], End: tabs.at(-1) }[key];
    if (!next) return;
    selectTab(next);
    next.focus();
  });
}
importButton.addEventListener("click", () => browser.chooseFile(fileInput));
fileInput.addEventListener("change", () => {
  const files = [...fileInput.files!];
  if (files.length > 0) void importFrom(files);
});
followSystemBox.addEventListener("change", async () => {
  await run(() => setFollowSystem(storage, followSystemBox.checked, systemMode()));
  // Another theme can be in use now.
  showSelected(themeList);
});
inlineBox.addEventListener("change", () => run(() => setFont(storage, { inline: inlineBox.checked })));
ligaturesBox.addEventListener("change", () => run(() => setFont(storage, { ligatures: ligaturesBox.checked })));
changedFilesBox.addEventListener("change", () => run(() => setIconSettings(storage, { changedFiles: changedFilesBox.checked })));
signAtEndBox.addEventListener("change", () => run(() => setIconSettings(storage, { signAtEnd: signAtEndBox.checked })));
addFontButton.addEventListener("click", openPicker);
element("back").addEventListener("click", () => {
  closePicker();
  addFontButton.focus();
});
message.addEventListener("animationend", ({ animationName }) => {
  if (animationName === "expire") showStatus([]);
});
for (const list of [themeList, iconPackList, fontList]) addKeyboard(list);
matchMedia(SYSTEM_IS_DARK).addEventListener("change", () => {
  if (!rendered) return;
  render(rendered);
  showSelected(themeList);
});
otherCopies.addEventListener("message", () => {
  renderAfter(() => loadLatestState(storage)).catch(console.error);
});
showView();
void run(async () => {
  githubMode = await loadGitHubMode(storage);
  await rebuildCss(storage);
  return loadState(storage);
}).finally(() => {
  document.body.classList.remove("loading");
  browser.onShown?.();
  showSelected(themeList);
});

function isSelected(tab: HTMLElement): boolean {
  return tab.ariaSelected === "true";
}

function selectTab(selected: HTMLElement): void {
  if (isSelected(selected)) return;
  // An import that ends can switch tabs while that page is open.
  if (addingFont) closePicker();
  for (const tab of tabs) {
    tab.ariaSelected = String(tab === selected);
    tab.tabIndex = tab === selected ? 0 : -1;
  }
  showView();
  showStatus([]);
  showSelected(element(selected.getAttribute("aria-controls")!));
}

/** Shows the selected tab with its main button, or the page for adding a font. */
function showView(): void {
  element("library").hidden = addingFont;
  for (const tab of tabs) element(tab.getAttribute("aria-controls")!).hidden = !isSelected(tab);
  addFontButton.hidden = addingFont || !isSelected(fontsTab);
  importButton.hidden = isSelected(fontsTab);
  importButton.disabled = importing;
  if (importing) importButton.textContent = "Importing…";
  else importButton.textContent = isSelected(iconsTab) ? "Import icons…" : "Import themes…";
}

/** Scrolls the item in use into view. */
function showSelected(list: HTMLElement): void {
  list.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest", inline: "start" });
}

/** Scrolls the new items into view, as far as they fit, and returns the button of the most important one. That they are in the list says that the import worked. */
function showImported(list: HTMLElement, items: { id: string }[]): HTMLElement | null | undefined {
  const ids = new Set(items.map(({ id }) => id));
  const rows = [...list.querySelectorAll("li")].filter((row) => ids.has(row.dataset.item!));
  const inUse = rows.find((row) => row.querySelector("[aria-current=true]"));
  for (const row of [rows.at(-1), rows[0], inUse]) row?.scrollIntoView({ block: "nearest" });
  return (inUse ?? rows[0])?.querySelector<HTMLElement>(".use");
}

/** As long as Windows waits for the second click of a double click. */
const DOUBLE_CLICK_MS = 500;
let lastClick: MouseEvent | undefined;
/** The click that opened or closed the page for adding a font. Clicks on × all count, so that several items can be removed quickly. */
let switchedBy: MouseEvent | undefined;

// The second click of a double click would hit whatever the first one brought up below the pointer.
// Its detail does not tell, because browsers count from one again when another element is there.
document.addEventListener("click", (event) => {
  const again = switchedBy && event.detail > 0 && event.timeStamp - switchedBy.timeStamp < DOUBLE_CLICK_MS
    && Math.hypot(event.x - switchedBy.x, event.y - switchedBy.y) < 5;
  if (again) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  lastClick = event;
  switchedBy = undefined;
}, { capture: true });

// In the same way, a held key would press the button that the focus moves on to.
document.addEventListener("keydown", (event) => {
  if (event.repeat && event.key === "Enter" && event.target instanceof HTMLButtonElement) event.preventDefault();
});

function openPicker(): void {
  switchedBy = lastClick;
  addingFont = true;
  showView();
  showStatus([]);
  void showFontPicker(async (name) => {
    closePicker();
    await run(() => addFont(storage, name));
    fontList.querySelector<HTMLElement>("[aria-current=true]")?.focus();
  });
}

function closePicker(): void {
  switchedBy = lastClick;
  hideFontPicker();
  addingFont = false;
  showView();
  showStatus([]);
}

async function importFrom(files: File[]): Promise<void> {
  const themes: { id: string }[] = [];
  const iconPacks: { id: string }[] = [];
  const messages: Message[] = [];
  let next: HTMLElement | null | undefined;
  importing = true;
  showView();
  showStatus([]);
  try {
    // Each is saved before the next one, so that one that does not fit in the browser's space does not keep out the others.
    for (const file of files) {
      try {
        const result = await readFile(file);
        const read = result.imported.map(({ theme }) => theme);
        if (read.length + result.iconPacks.length > 0) await save(() => addImported(storage, read, result.iconPacks));
        themes.push(...read);
        iconPacks.push(...result.iconPacks);
        messages.push(...problems(result));
      } catch (error) {
        const text = errorText(error);
        messages.push({ text: files.length > 1 ? `${file.name}: ${text}` : text, problem: true });
      }
    }
    // A file can be imported from any tab, but what is new has to be seen.
    if (themes.length === 0 && iconPacks.length > 0) selectTab(iconsTab);
    else if (iconPacks.length === 0 && themes.length > 0) selectTab(themesTab);
    showStatus(messages);
    const [theme, iconPack] = [showImported(themeList, themes), showImported(iconPackList, iconPacks)];
    next = isSelected(iconsTab) ? iconPack : theme;
  } finally {
    importing = false;
    showView();
    // Lets the same files be chosen again.
    fileInput.value = "";
    // Screen readers read what has the focus when the browser's window comes back. An announcement could be lost.
    (next ?? importButton).focus({ preventScroll: true });
  }
}

async function readFile(file: File): Promise<ImportResult> {
  try {
    return await importFile(file);
  } catch (error) {
    if (error instanceof ImportError) throw error;
    console.error(error);
    throw new ImportError("This file could not be read.");
  }
}

/** Makes a change and shows the result, or shows the saved state again and returns false if it fails. */
async function run(change: () => Promise<State>): Promise<boolean> {
  showStatus([]);
  try {
    await save(change);
    return true;
  } catch (error) {
    let text = errorText(error);
    try {
      await renderAfter(() => loadState(storage));
    } catch (error) {
      console.error(error);
      text = "Your settings could not be read. Close hubcoat and open it again.";
    }
    showStatus([{ text, problem: true }]);
    return false;
  }
}

/** Makes a change, and shows the result in every open copy of this page. */
async function save(change: () => Promise<State>): Promise<void> {
  await renderAfter(change);
  otherCopies.postMessage(null);
}

/** Shows the result of a change, unless a newer one is on its way. That one's result includes this one. */
async function renderAfter(change: () => Promise<State>): Promise<void> {
  const number = ++latestChange;
  const state = await change();
  if (number === latestChange) render(state);
}

function render(state: State): void {
  rendered = state;
  const { themes, lightId, darkId, followSystem, fonts, font, iconPacks, iconPackId, iconSettings } = state;
  const focusedId = document.activeElement?.id;
  const system = systemMode();
  const activeTheme = shownTheme(state, system);
  showColors(state);
  element("no-themes").hidden = themes.length > 0;
  themeList.replaceChildren(
    githubColorsRow(!activeTheme, followSystem && Boolean(lightId ?? darkId)),
    ...sorted(themes, (theme) => theme.name).map((theme, index) => themeRow(theme, index, theme === activeTheme, {
      sign: followSystem ? { [lightId ?? ""]: "sun", [darkId ?? ""]: "moon" }[theme.id] : undefined,
      later: followSystem && theme.type !== system,
    })),
  );
  followSystemBox.checked = followSystem;
  // It would have no effect. It can always be turned off, though.
  followSystemBox.disabled = !lightId && !darkId && !followSystem;
  element("no-fonts").hidden = fonts.length > 0;
  fontList.replaceChildren(
    githubFontRow(font.family === ""),
    ...sorted(fonts, (name) => name).map((name, index) => fontRow(name, index, name === font.family)),
  );
  element("no-icon-packs").hidden = iconPacks.length > 0;
  iconPackList.replaceChildren(
    githubIconsRow(iconPackId === null),
    ...sorted(iconPacks, (pack) => pack.name).map((pack, index) => iconPackRow(pack, index, pack.id === iconPackId, activeTheme?.type)),
  );
  showIconOptions(iconPacks.find((pack) => pack.id === iconPackId), iconSettings, activeTheme?.type);
  showFontOptions(font);
  showSample(font, activeTheme);
  for (const list of [themeList, iconPackList, fontList]) setStop(list);
  setAddedFonts(fonts);
  if (focusedId) document.getElementById(focusedId)?.focus();
}

/** In alphabetical order. GitHub's own colors, font and icons come before it. */
function sorted<T>(items: T[], nameOf: (item: T) => string): T[] {
  return [...items].sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }));
}

/** Without a theme, popup.css has GitHub's own colors, light or dark by color scheme. */
function showColors(state: State): void {
  const { style } = document.documentElement;
  try {
    for (const mode of ["light", "dark"] as const) localStorage.setItem(LAST_COLORS_KEYS[mode], colorsOf(shownTheme(state, mode)));
  } catch (error) {
    // Only costs the next popup its head start.
    console.warn(error);
  }
  style.cssText = colorsOf(shownTheme(state, systemMode()));
}

function colorsOf(theme: Theme | undefined): string {
  const variables = Object.entries(theme ? popupVariables(theme) : {}).map(([name, value]) => `${name}: ${value};`);
  const scheme = theme?.type ?? (githubMode === "auto" ? "" : githubMode);
  return [...variables, scheme && `color-scheme: ${scheme};`].join(" ");
}

function showIconOptions(pack: ListedIconPack | undefined, { changedFiles, signAtEnd }: IconSettings, themeType?: ThemeType): void {
  changedFilesBox.checked = changedFiles;
  changedFilesBox.disabled = !pack;
  signAtEndBox.checked = signAtEnd;
  signAtEndBox.disabled = !pack || !changedFiles;
  const pictures = pack ? shownPreview(pack, themeType) : [];
  element("icons-in-repository").replaceChildren(...SAMPLE_FILES.map(({ name, position }) => sampleFile(name, pictures[position])));
  element("icons-in-pull-request").replaceChildren(...SAMPLE_FILES.map(({ name, position, change }) =>
    sampleFile(name, changedFiles ? pictures[position] : null, { change, signAtEnd })));
}

/** A new JavaScript file and a changed Markdown file, with the positions of their pictures in the previews. */
const SAMPLE_FILES = [
  { name: "index.js", position: 1, change: "octicon-file-added" },
  { name: "README.md", position: 3, change: "octicon-file-diff" },
] as const;

/** A row as in GitHub's lists. Without a picture, it has GitHub's own icon, which shows changes by itself. */
function sampleFile(name: string, picture: string | null | undefined, changed?: { change: (typeof SAMPLE_FILES)[number]["change"]; signAtEnd: boolean }): HTMLElement {
  const line = create("div");
  if (!picture) {
    if (changed) line.className = changed.change;
    line.append(element<HTMLTemplateElement>(changed?.change ?? "github-file").content.cloneNode(true), itemName(name));
    return line;
  }
  line.append(create("img", { src: pictureUrl(picture), alt: "" }), itemName(name));
  if (changed) {
    const sign = create("span", { className: "sign" });
    sign.style.cssText = signStyle(changed.change);
    if (changed.signAtEnd) line.append(sign);
    else line.firstElementChild!.after(sign);
  }
  return line;
}

function showFontOptions({ family, inline, ligatures }: FontSettings): void {
  const font = family || firstInstalled(GITHUB_CODE_FONTS);
  // Nothing is known about a font that is not installed here.
  const noLigatures = font !== undefined && isInstalled(font) && !hasLigatures(font);
  inlineBox.checked = inline;
  // Shows what the setting does.
  element("inline-code").style.fontFamily = codeFonts(inline ? family : "");
  inlineBox.disabled = family === "";
  // Before and after, whether the setting is on or not.
  const [before, after] = [element("no-ligature"), element("ligature")];
  for (const example of [before, after]) example.style.fontFamily = codeFonts(family);
  // The font draws its own ligature, if it has this one.
  after.textContent = font && hasLigatures(font, ["!="]) ? "!=" : "≠";
  ligaturesBox.checked = ligatures;
  ligaturesBox.disabled = family === "" || noLigatures;
  element("no-ligatures").hidden = !noLigatures;
}

const codeFonts = (family: string) => (family ? `"${family}", ${GITHUB_CODE_FONTS}` : GITHUB_CODE_FONTS);

/** Draws the sample code as GitHub's pages draw code with these settings. */
function showSample({ family, ligatures }: FontSettings, theme: Theme | undefined): void {
  sample.style.fontFamily = codeFonts(family);
  sample.style.fontVariantLigatures = family && !ligatures ? "none" : "";
  const styles = theme ? tokenStyles(theme) : [];
  for (const token of sample.querySelectorAll("span")) {
    token.style.cssText = "";
    for (const { selectors, declarations } of styles) {
      if (!token.matches(selectors.join())) continue;
      for (const [property, value] of Object.entries(declarations)) token.style.setProperty(property, value);
    }
  }
}

/** While themes are used in the other mode, choosing GitHub's own colors still makes a difference. */
function githubColorsRow(selected: boolean, clearable: boolean): HTMLElement {
  const tile = preview(GITHUB_PREVIEW);
  tile.classList.add("github");
  // Otherwise light or dark like the operating system, as GitHub is for visitors.
  if (githubMode !== "auto") tile.style.colorScheme = githubMode;
  return row({
    id: "github-colors",
    // The name of GitHub's design system, which its light and dark colors belong to.
    content: [tile, itemName("Primer"), note("GitHub default")],
    selected,
    clickable: clearable,
    select: () => activateTheme(storage, null),
  });
}

function themeRow(theme: Theme, index: number, selected: boolean, { sign, later }: { sign?: string; later: boolean }): HTMLElement {
  const type = note(theme.type === "light" ? "Light" : "Dark");
  if (sign) type.prepend(element<HTMLTemplateElement>(sign).content.cloneNode(true));
  const item = row({
    id: `theme-${index}`,
    content: [preview(previewColors(theme)), itemName(theme.name), type],
    selected,
    later,
    select: () => activateTheme(storage, theme.id),
    removal: { name: theme.name, remove: () => removeTheme(storage, theme.id) },
  });
  item.dataset.item = theme.id;
  return item;
}

function githubFontRow(selected: boolean): HTMLElement {
  return row({
    id: "github-font",
    content: [fontName(firstInstalled(GITHUB_CODE_FONTS) ?? "Fixed-width font"), note("GitHub default")],
    selected,
    select: () => setFont(storage, { family: "" }),
  });
}

function fontRow(name: string, index: number, selected: boolean): HTMLElement {
  return row({
    id: `font-${index}`,
    content: isInstalled(name) ? [fontName(name)] : [fontName(name), note("Not installed")],
    selected,
    select: () => setFont(storage, { family: name }),
    removal: { name, remove: () => removeFont(storage, name) },
  });
}

function githubIconsRow(selected: boolean): HTMLElement {
  const icons = create("span", { className: "icons" });
  icons.append(...Array.from({ length: 4 }, (_, index) => githubIcon(index)));
  return row({
    id: "github-icons",
    // The name of GitHub's own icons.
    content: [icons, itemName("Octicons"), note("GitHub default")],
    selected,
    select: () => chooseIconPack(storage, null),
  });
}

/** The pack's pictures for the light or dark look that GitHub has. */
function shownPreview({ preview, lightPreview }: ListedIconPack, themeType?: ThemeType): (string | null)[] {
  const mode = themeType ?? (githubMode === "auto" ? systemMode() : githubMode);
  return (mode === "light" && lightPreview) || preview;
}

function iconPackRow(pack: ListedIconPack, index: number, selected: boolean, themeType?: ThemeType): HTMLElement {
  const { id, name } = pack;
  const icons = create("span", { className: "icons" });
  // Where the pack has no icon, GitHub's own stays.
  icons.append(...shownPreview(pack, themeType).map((picture, index) =>
    picture === null ? githubIcon(index) : create("img", { src: pictureUrl(picture), alt: "" })));
  const item = row({
    id: `icon-pack-${index}`,
    content: [icons, itemName(name)],
    selected,
    select: () => chooseIconPack(storage, id),
    removal: { name, remove: () => removeIconPack(storage, id) },
  });
  item.dataset.item = id;
  return item;
}

/** A preview shows a folder and then files, which all have the same icon on GitHub. */
function githubIcon(index: number): Node {
  return element<HTMLTemplateElement>(index === 0 ? "github-folder" : "github-file").content.cloneNode(true);
}

interface Row {
  id: string;
  content: HTMLElement[];
  selected: boolean;
  /** Whether choosing it does something although it is in use. */
  clickable?: boolean;
  /** Whether choosing it does not put it in use yet, because it is for the other mode of the system. */
  later?: boolean;
  select(): Promise<State>;
  /** Left out for GitHub's own colors, font and icons, which are always there. */
  removal?: {
    name: string;
    remove(): Promise<State>;
  };
}

/** One of the choices in a list, of which exactly one is in use. */
function row({ id, content, selected, clickable, later, select, removal }: Row): HTMLElement {
  const use = useButton(content, { id, ariaCurrent: String(selected) });
  use.addEventListener("click", () => {
    if (use.ariaCurrent === "true" && !clickable) return;
    // Shown before it is saved, so that it responds at once.
    if (!later) for (const other of use.closest("ul")!.querySelectorAll(".use")) other.ariaCurrent = String(other === use);
    void run(select);
  });
  return listRow(use, ...(removal ? [removeButton(id, removal)] : []));
}

function removeButton(rowId: string, { name, remove }: NonNullable<Row["removal"]>): HTMLElement {
  const button = create("button", { type: "button", className: "icon-button remove", id: `remove-${rowId}`, tabIndex: -1, ariaLabel: `Remove ${name}` });
  // The tooltip is on the cross, because screen readers would read one on the button after its name.
  button.append(cross());
  button.addEventListener("click", async () => {
    const list = button.closest("ul")!;
    if (!(await run(remove))) return;
    announcement.textContent = `Removed ${name}`;
    // Focus moves to the row that took this one's place, or else to the one before.
    if (!document.getElementById(button.id)) [...list.querySelectorAll<HTMLElement>("li:last-child button")].at(-1)!.focus();
  });
  return button;
}

function cross(): Node {
  return element<HTMLTemplateElement>("cross").content.cloneNode(true);
}

function note(text: string): HTMLElement {
  return create("span", { className: "note", textContent: text });
}

/** A tiny GitHub page: the menu bar, and the page below it with dots in its main colors. */
function preview({ menuBar, page, dots }: Preview): HTMLElement {
  const tile = create("span", { className: "preview" });
  tile.style.backgroundColor = page;
  tile.style.setProperty("--menu-bar", menuBar);
  for (const color of dots) {
    const dot = create("span");
    dot.style.backgroundColor = color;
    tile.append(dot);
  }
  return tile;
}

/** What did not work in an import. The rest can be seen in the list. */
function problems({ imported, iconPacks, failed }: ImportResult): Message[] {
  const messages: Message[] = [];
  for (const { theme, skipped, notes } of imported) {
    if (skipped > 0) {
      const values = skipped === 1 ? "1 unusable value was" : `${skipped} unusable values were`;
      messages.push({ text: `${theme.name}: ${values} skipped.` });
    }
    for (const note of notes) messages.push({ text: `${theme.name}: ${note}`, problem: true });
  }
  for (const { name, leftOut } of iconPacks) {
    const icons = leftOut === 1 ? "1 icon was" : `${leftOut} icons were`;
    if (leftOut > 0) messages.push({ text: `${name}: ${icons} left out, because the pictures cannot be used.` });
  }
  for (const { name, reason } of failed) messages.push({ text: `${name} was not imported. ${reason}`, problem: true });
  return messages;
}

function errorText(error: unknown): string {
  if (error instanceof ImportError) return error.message;
  console.error(error);
  // Browsers name the limit in their message, and have no other sign for it.
  if (/quota/i.test(String(error))) {
    return "Your changes could not be saved, because the browser has no space left for them. Remove a theme or icon pack first.";
  }
  return "Your changes could not be saved. Nothing was changed.";
}

/** Shows a warning sign with the messages, for a few seconds or until the user does something else. */
function showStatus(messages: Message[]): void {
  announcement.textContent = "";
  document.getElementById("warning")?.remove();
  status.replaceChildren();
  if (messages.length === 0) return;
  // The sign refers to this and not to the status itself, which Firefox does not take as a description.
  const texts = create("div", { id: "warning-text" });
  texts.append(...messages.map(({ text }) => create("p", { textContent: text })));
  status.append(texts);
  // A new sign each time, so that its time starts again.
  message.prepend(element<HTMLTemplateElement>("warning-sign").content.cloneNode(true));
  const sign = element("warning");
  sign.classList.toggle("problem", messages.some(({ problem }) => problem));
  // A click would leave the focus on the sign, and its text open. The keyboard can still get there.
  sign.addEventListener("mousedown", (event) => event.preventDefault());
}
