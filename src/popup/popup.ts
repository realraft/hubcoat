import { type IconSettings, signStyle } from "../file-icons/changes";
import { pictureUrl } from "../file-icons/picture";
import {
  activateTheme, addFont, addImported, chooseIconPack, type GitHubMode, type ListedIconPack, loadGitHubMode, loadState, rebuildCss,
  removeFont, removeIconPack, removeTheme, setFollowSystem, setFont, setIconSettings, shownTheme, type State,
} from "../storage";
import type { FontSettings } from "../theme/font";
import { GITHUB_CODE_FONTS } from "../theme/github";
import { importFile } from "../theme/import";
import { ImportError, type ImportResult, type Theme, type ThemeType } from "../theme/types";
import { LAST_COLORS_KEYS, popupVariables, SYSTEM_IS_DARK, systemMode } from "./colors";
import { firstInstalled, hasLigatures, type InstalledFont, installedFonts, isInstalled } from "./installed";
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
const picker = element("font-picker");
const searchInput = element<HTMLInputElement>("search");
const fixedWidthBox = element<HTMLInputElement>("only-fixed-width");
const installedList = element("installed");
const installedNote = element("installed-note");
const message = element("message");
const status = element("status");
const announcement = element("announcement");

let importing = false;
let githubMode: GitHubMode = "auto";
/** What the popup shows. */
let rendered: State | undefined;

/** Counts the changes made, to tell which one is the newest. */
let latestChange = 0;

/** The fonts found so far, each with its row, while the page for adding one is open. */
let found: { font: InstalledFont; row: HTMLElement }[] = [];
let searching: AbortController | undefined;
let listingFailed = false;
let countTimer: ReturnType<typeof setTimeout> | undefined;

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
importButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) void importFrom(file);
});
followSystemBox.addEventListener("change", () => run(() => setFollowSystem(storage, followSystemBox.checked, systemMode())));
inlineBox.addEventListener("change", () => run(() => setFont(storage, { inline: inlineBox.checked })));
ligaturesBox.addEventListener("change", () => run(() => setFont(storage, { ligatures: ligaturesBox.checked })));
changedFilesBox.addEventListener("change", () => run(() => setIconSettings(storage, { changedFiles: changedFilesBox.checked })));
signAtEndBox.addEventListener("change", () => run(() => setIconSettings(storage, { signAtEnd: signAtEndBox.checked })));
addFontButton.addEventListener("click", () => void openPicker());
element("back").addEventListener("click", () => {
  closePicker();
  addFontButton.focus();
});
message.addEventListener("animationend", ({ animationName }) => {
  if (animationName === "expire") showStatus([]);
});
for (const input of [searchInput, fixedWidthBox]) {
  input.addEventListener("input", () => {
    filterFonts();
    announceCount();
  });
}
for (const list of [themeList, iconPackList, fontList, installedList]) {
  list.addEventListener("keydown", moveInList);
  list.addEventListener("focusin", ({ target }) => setStop(list, target as HTMLElement));
  // Coming back starts at the item in use again.
  list.addEventListener("focusout", ({ relatedTarget }) => {
    if (!list.contains(relatedTarget as Node | null)) setStop(list);
  });
}
matchMedia(SYSTEM_IS_DARK).addEventListener("change", () => {
  if (!rendered) return;
  render(rendered);
  showSelected(themeList);
});
showImportButton();
void run(async () => {
  githubMode = await loadGitHubMode(storage);
  await rebuildCss(storage);
  return loadState(storage);
}).finally(() => {
  document.body.classList.remove("loading");
  showSelected(themeList);
});

function isSelected(tab: HTMLElement): boolean {
  return tab.ariaSelected === "true";
}

function selectTab(selected: HTMLElement): void {
  if (isSelected(selected)) return;
  for (const tab of tabs) {
    tab.ariaSelected = String(tab === selected);
    tab.tabIndex = tab === selected ? 0 : -1;
    element(tab.getAttribute("aria-controls")!).hidden = tab !== selected;
  }
  addFontButton.hidden = selected !== fontsTab;
  showImportButton();
  showStatus([]);
  showSelected(element(selected.getAttribute("aria-controls")!));
}

function showImportButton(): void {
  importButton.hidden = isSelected(fontsTab);
  importButton.disabled = importing;
  if (importing) importButton.textContent = "Importing…";
  else importButton.textContent = isSelected(iconsTab) ? "Import icons…" : "Import theme…";
}

/** Makes one button the only one in the list that Tab stops at: the item in use, or the first one. */
function setStop(list: HTMLElement, stop = list.querySelector<HTMLElement>("[aria-current=true]") ?? list.querySelector<HTMLElement>("li:not([hidden]) .use")): void {
  for (const button of list.querySelectorAll<HTMLElement>('[tabindex="0"]')) button.tabIndex = -1;
  if (stop) stop.tabIndex = 0;
}

/** Up, Down, Home and End move between the items, and Right and Left between an item and its button for removing it. */
function moveInList(event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const rows = [...(event.currentTarget as HTMLElement).querySelectorAll("li:not([hidden])")];
  const row = (event.target as HTMLElement).closest("li")!;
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
/** The click that opened or closed the page for adding a font. */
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

async function openPicker(): Promise<void> {
  switchedBy = lastClick;
  element("library").hidden = true;
  addFontButton.hidden = true;
  picker.hidden = false;
  searchInput.value = "";
  fixedWidthBox.checked = true;
  found = [];
  listingFailed = false;
  installedList.replaceChildren();
  installedList.hidden = true;
  installedNote.textContent = "";
  showStatus([]);
  searchInput.focus();

  const { signal } = (searching = new AbortController());
  try {
    for await (const fonts of installedFonts()) {
      if (signal.aborted) return;
      const more = fonts.map((font) => ({ font, row: installedRow(font.name) }));
      found.push(...more);
      installedList.append(...more.map(({ row }) => row));
      filterFonts();
    }
    searching = undefined;
    filterFonts();
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    searching = undefined;
    listingFailed = true;
    filterFonts();
  }
}

function closePicker(): void {
  switchedBy = lastClick;
  searching?.abort();
  searching = undefined;
  clearTimeout(countTimer);
  // Otherwise the list would be scrolled as far the next time.
  installedList.scrollTop = 0;
  picker.hidden = true;
  element("library").hidden = false;
  addFontButton.hidden = false;
  showStatus([]);
}

function filterFonts(): void {
  const text = searchInput.value.trim().toLowerCase();
  const matches = found.filter(({ font }) => font.name.toLowerCase().includes(text) && !rendered?.fonts.includes(font.name));
  const shown = new Set(fixedWidthBox.checked ? matches.filter(({ font }) => font.fixedWidth) : matches);
  for (const entry of found) entry.row.hidden = !shown.has(entry);
  installedList.hidden = shown.size === 0;
  if (!installedList.contains(document.activeElement)) setStop(installedList);
  // While fonts are still being added, a match can follow.
  let help = "";
  if (listingFailed) help = "The fonts on this computer could not be listed.";
  else if (shown.size === 0 && !searching) {
    const added = rendered?.fonts.some((name) => name.toLowerCase().includes(text));
    if (matches.length > 0) help = `${added ? "Already in your list." : "No fixed-width font has this name."} Turn off the option above to see others.`;
    else help = added ? "Already in your list." : "No installed font has this name. Install the font on this computer first, then add it here.";
  }
  // Screen readers would read the same text again after every letter.
  if (installedNote.textContent !== help) installedNote.textContent = help;
}

/** Says how many fonts there are to choose from, once no one is typing. That there are none is shown, and read from there. */
function announceCount(): void {
  clearTimeout(countTimer);
  announcement.textContent = "";
  countTimer = setTimeout(() => {
    if (searching) return announceCount();
    const count = installedList.querySelectorAll("li:not([hidden])").length;
    if (count > 0) announcement.textContent = count === 1 ? "1 font found" : `${count} fonts found`;
  }, 500);
}

function installedRow(name: string): HTMLElement {
  const use = useButton([fontName(name)]);
  use.addEventListener("click", async () => {
    closePicker();
    await run(() => addFont(storage, name));
    fontList.querySelector<HTMLElement>("[aria-current=true]")?.focus();
  });
  return listRow(use);
}

async function importFrom(file: File): Promise<void> {
  let next: HTMLElement | null | undefined;
  importing = true;
  showImportButton();
  showStatus([]);
  try {
    const result = await importFile(file);
    const themes = result.imported.map(({ theme }) => theme);
    const { iconPacks } = result;
    if (themes.length + iconPacks.length > 0) await renderAfter(() => addImported(storage, themes, iconPacks));
    // A file can be imported from any tab, but what is new has to be seen.
    if (themes.length === 0 && iconPacks.length > 0) selectTab(iconsTab);
    else if (iconPacks.length === 0 && themes.length > 0) selectTab(themesTab);
    showStatus(problems(result));
    const [theme, iconPack] = [showImported(themeList, themes), showImported(iconPackList, iconPacks)];
    next = isSelected(iconsTab) ? iconPack : theme;
  } catch (error) {
    showStatus([{ text: errorText(error), problem: true }]);
  } finally {
    importing = false;
    showImportButton();
    // Lets the same file be chosen again.
    fileInput.value = "";
    // Screen readers read what has the focus when the browser's window comes back. An announcement could be lost.
    (next ?? importButton).focus({ preventScroll: true });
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
      text = "Your settings could not be read. Close hubcoat and open it again.";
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
  // It would have no effect.
  followSystemBox.disabled = !lightId && !darkId;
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
  // A font may just have been removed.
  if (!picker.hidden) filterFonts();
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
  // Nothing is known about a font that is not installed here.
  const noLigatures = family !== "" && isInstalled(family) && !hasLigatures(family);
  inlineBox.checked = inline;
  inlineBox.disabled = family === "";
  ligaturesBox.checked = ligatures;
  ligaturesBox.disabled = family === "" || noLigatures;
  element("no-ligatures").hidden = !noLigatures;
}

/** Draws the sample code as GitHub's pages draw code with these settings. */
function showSample({ family, ligatures }: FontSettings, theme: Theme | undefined): void {
  sample.style.fontFamily = family ? `"${family}", ${GITHUB_CODE_FONTS}` : GITHUB_CODE_FONTS;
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
  const mode = themeType ?? githubMode;
  const light = mode === "light" || (mode === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
  return (light && lightPreview) || preview;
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

/** Screen readers would stop at the row itself as well, before the buttons in it. */
function listRow(...buttons: HTMLElement[]): HTMLElement {
  const item = create("li", { role: "none" });
  item.append(...buttons);
  return item;
}

/** Screen readers get one label instead of the parts, because they would stop at each of them. */
function useButton(content: HTMLElement[], properties: Partial<HTMLButtonElement> = {}): HTMLButtonElement {
  const texts = content.flatMap((part) => [...part.childNodes]).map((node) => node.textContent!.trim());
  for (const part of content) part.ariaHidden = "true";
  const button = create("button", { type: "button", className: "use", tabIndex: -1, ariaLabel: texts.filter(Boolean).join(", "), ...properties });
  // The spaces cannot be seen, but tell voice control where the words end.
  button.append(...content.flatMap((part, index) => (index === 0 ? [part] : [" ", part])));
  return button;
}

function removeButton(rowId: string, { name, remove }: NonNullable<Row["removal"]>): HTMLElement {
  const button = create("button", { type: "button", className: "icon-button remove", id: `remove-${rowId}`, tabIndex: -1, ariaLabel: `Remove ${name}` });
  // The tooltip is on the cross, because screen readers would read one on the button after its name.
  button.append(cross());
  // Focus moves on to the next row, which would be removed as well.
  button.addEventListener("keydown", (event) => {
    if (event.repeat && event.key === "Enter") event.preventDefault();
  });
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

function itemName(name: string): HTMLElement {
  return create("span", { className: "name", textContent: name, title: name });
}

function note(text: string): HTMLElement {
  return create("span", { className: "note", textContent: text });
}

/** The name written in the font itself, or in the popup's font if it is not installed. */
function fontName(name: string): HTMLElement {
  const label = itemName(name);
  label.style.fontFamily = `"${name}", var(--text-font)`;
  return label;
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
  status.replaceChildren(...messages.map(({ text }) => create("p", { textContent: text })));
  if (messages.length === 0) return;
  // A new sign each time, so that its time starts again.
  message.prepend(element<HTMLTemplateElement>("warning-sign").content.cloneNode(true));
  const sign = element("warning");
  sign.classList.toggle("problem", messages.some(({ problem }) => problem));
  // A click would leave the focus on the sign, and its text open. The keyboard can still get there.
  sign.addEventListener("mousedown", (event) => event.preventDefault());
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
