/** The page for adding a font: the fonts installed on this computer, to search and choose from. */

import { browser } from "#browser";
import { element } from "./elements";
import { type InstalledFont, installedFont, installedFonts } from "./installed";
import { addKeyboard, fontName, listRow, setStop, useButton } from "./list";

const picker = element("font-picker");
const searchInput = element<HTMLInputElement>("search");
const fixedWidthBox = element<HTMLInputElement>("only-fixed-width");
const installedList = element("installed");
const installedNote = element("installed-note");
const announcement = element("announcement");

interface Entry {
  font: InstalledFont;
  row: HTMLElement;
}

/** The fonts found so far, each with its row, while the page is open. */
let found: Entry[] = [];
/** The one found by its full name, where the browser does not list all fonts. */
let typed: Entry | undefined;
let onChoose: (name: string) => void;
/** The fonts already in the user's list, which are not offered again, in lowercase. */
let added: string[] = [];
let searching: AbortController | undefined;
let listingFailed = false;
let countTimer: ReturnType<typeof setTimeout> | undefined;

for (const input of [searchInput, fixedWidthBox]) {
  input.addEventListener("input", () => {
    filterFonts();
    announceCount();
  });
}
addKeyboard(installedList);
if (!browser.listsAllFonts) {
  element("picker-help").textContent += " This browser does not list them all, so type the full name of one that is missing.";
}

export async function showFontPicker(choose: (name: string) => void): Promise<void> {
  onChoose = choose;
  picker.hidden = false;
  searchInput.value = "";
  fixedWidthBox.checked = true;
  found = [];
  typed = undefined;
  listingFailed = false;
  installedList.replaceChildren();
  installedList.hidden = true;
  installedNote.textContent = "";
  searchInput.focus();

  const { signal } = (searching = new AbortController());
  try {
    for await (const fonts of installedFonts()) {
      if (signal.aborted) return;
      const more = fonts.map(entryFor);
      found.push(...more);
      installedList.append(...more.map(({ row }) => row));
      filterFonts();
    }
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    listingFailed = true;
  }
  searching = undefined;
  filterFonts();
}

export function hideFontPicker(): void {
  searching?.abort();
  searching = undefined;
  clearTimeout(countTimer);
  // Otherwise the list would be scrolled as far the next time.
  installedList.scrollTop = 0;
  picker.hidden = true;
}

/** Tells the page which fonts are already in the user's list. That can change while it is open. */
export function setAddedFonts(fonts: string[]): void {
  added = fonts.map((name) => name.toLowerCase());
  if (!picker.hidden) filterFonts();
}

function filterFonts(): void {
  if (!browser.listsAllFonts) findTyped(searchInput.value.trim());
  const text = searchInput.value.trim().toLowerCase();
  const names = typed ? [...found, typed] : found;
  const matches = names.filter(({ font }) => font.name.toLowerCase().includes(text) && !added.includes(font.name.toLowerCase()));
  const shown = new Set(fixedWidthBox.checked ? matches.filter(({ font }) => font.fixedWidth) : matches);
  for (const entry of names) entry.row.hidden = !shown.has(entry);
  installedList.hidden = shown.size === 0;
  if (!installedList.contains(document.activeElement)) setStop(installedList);
  // While fonts are still being added, a match can follow.
  let help = "";
  if (listingFailed) help = "The fonts on this computer could not be listed.";
  else if (shown.size === 0 && !searching) {
    const inList = added.some((name) => name.includes(text));
    if (matches.length > 0) help = `${inList ? "Already in your list." : "No fixed-width font has this name."} Turn off the option above to see others.`;
    else if (inList) help = "Already in your list.";
    else if (!browser.listsAllFonts && text === "") help = "No well-known code font was found.";
    else if (!browser.listsAllFonts) help = "Type the font's full name. If it is still not found then, install it on this computer first.";
    else help = "No installed font has this name. Install the font on this computer first, then add it here.";
  }
  // Screen readers would read the same text again after every letter.
  if (installedNote.textContent !== help) installedNote.textContent = help;
}

/** Offers the font with this name, in uppercase or lowercase, unless it was found already. */
function findTyped(name: string): void {
  const known = found.some(({ font }) => font.name.toLowerCase() === name.toLowerCase());
  if (!known && typed?.font.name === name) return;
  typed?.row.remove();
  const font = known ? undefined : installedFont(name);
  typed = font && entryFor(font);
  if (typed) installedList.append(typed.row);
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

function entryFor(font: InstalledFont): Entry {
  const use = useButton([fontName(font.name)]);
  use.addEventListener("click", () => onChoose(font.name));
  return { font, row: listRow(use) };
}
