/** The page for adding a font: the fonts installed on this computer, to search and choose from. */

import { element } from "./elements";
import { type InstalledFont, installedFonts } from "./installed";
import { addKeyboard, fontName, listRow, setStop, useButton } from "./list";

const picker = element("font-picker");
const searchInput = element<HTMLInputElement>("search");
const fixedWidthBox = element<HTMLInputElement>("only-fixed-width");
const installedList = element("installed");
const installedNote = element("installed-note");
const announcement = element("announcement");

/** The fonts found so far, each with its row, while the page is open. */
let found: { font: InstalledFont; row: HTMLElement }[] = [];
/** The fonts already in the user's list, which are not offered again. */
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

export async function showFontPicker(choose: (name: string) => void): Promise<void> {
  picker.hidden = false;
  searchInput.value = "";
  fixedWidthBox.checked = true;
  found = [];
  listingFailed = false;
  installedList.replaceChildren();
  installedList.hidden = true;
  installedNote.textContent = "";
  searchInput.focus();

  const { signal } = (searching = new AbortController());
  try {
    for await (const fonts of installedFonts()) {
      if (signal.aborted) return;
      const more = fonts.map((font) => ({ font, row: installedRow(font.name, choose) }));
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
  added = fonts;
  if (!picker.hidden) filterFonts();
}

function filterFonts(): void {
  const text = searchInput.value.trim().toLowerCase();
  const matches = found.filter(({ font }) => font.name.toLowerCase().includes(text) && !added.includes(font.name));
  const shown = new Set(fixedWidthBox.checked ? matches.filter(({ font }) => font.fixedWidth) : matches);
  for (const entry of found) entry.row.hidden = !shown.has(entry);
  installedList.hidden = shown.size === 0;
  if (!installedList.contains(document.activeElement)) setStop(installedList);
  // While fonts are still being added, a match can follow.
  let help = "";
  if (listingFailed) help = "The fonts on this computer could not be listed.";
  else if (shown.size === 0 && !searching) {
    const inList = added.some((name) => name.toLowerCase().includes(text));
    if (matches.length > 0) help = `${inList ? "Already in your list." : "No fixed-width font has this name."} Turn off the option above to see others.`;
    else help = inList ? "Already in your list." : "No installed font has this name. Install the font on this computer first, then add it here.";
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

function installedRow(name: string, choose: (name: string) => void): HTMLElement {
  const use = useButton([fontName(name)]);
  use.addEventListener("click", () => choose(name));
  return listRow(use);
}
