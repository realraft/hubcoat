import { contrast, enough, fade, flatten, hueDistance, isTransparent, mix, readable, seeThrough, withAlpha } from "./color";
import type { Theme, ThemeType } from "./types";

/**
 * The theme's colors by purpose, with every gap filled. All are opaque unless noted. Text that belongs to a background
 * other than the page's can always be read on it.
 */
export interface Palette {
  page: string;
  text: string;
  mutedText: string;
  disabledText: string;
  /** Slightly different from the page, for muted surfaces such as box headers and code blocks. */
  box: string;
  side: string;
  sideText: string;
  header: string;
  headerText: string;
  overlay: string;
  input: string;
  inputText: string;
  inputBorder: string;
  control: string;
  controlText: string;
  border: string;
  link: string;
  focus: string;
  activeTab: string;
  /** Usually transparent, because it is drawn over text. */
  selection: string;
  green: string;
  red: string;
  purple: string;
  yellow: string;
  /** Black or white: the best single choice for text on any of the status colors. */
  onStatus: string;
  addedLine: string;
  addedWord: string;
  removedLine: string;
  removedWord: string;
}

/** VS Code's own colors, for themes that leave the interface out. */
const VSCODE_DEFAULTS: Record<ThemeType, Record<string, string>> = {
  light: {
    "editor.background": "#ffffff",
    "editor.foreground": "#333333",
    "sideBar.background": "#f3f3f3",
    "titleBar.activeBackground": "#dddddd",
    "titleBar.activeForeground": "#333333",
    "editorWidget.background": "#f3f3f3",
    "input.background": "#ffffff",
    "textLink.foreground": "#006ab1",
    focusBorder: "#0090f1",
  },
  dark: {
    "editor.background": "#1e1e1e",
    "editor.foreground": "#cccccc",
    "sideBar.background": "#252526",
    "titleBar.activeBackground": "#3c3c3c",
    "titleBar.activeForeground": "#cccccc",
    "editorWidget.background": "#252526",
    "input.background": "#3c3c3c",
    "textLink.foreground": "#3794ff",
    focusBorder: "#007fd4",
  },
};

/** VS Code's default terminal colors, for themes that define no status colors. */
const STATUS_DEFAULTS: Record<ThemeType, { green: string; red: string; purple: string; yellow: string }> = {
  light: { green: "#107c10", red: "#cd3131", purple: "#bc05bc", yellow: "#949800" },
  dark: { green: "#0dbc79", red: "#cd3131", purple: "#bc3fbc", yellow: "#e5e510" },
};

const MAX_BORDER_CONTRAST = 3;
/** Below this, a line or an outline is practically invisible. */
const MIN_LINE_CONTRAST = 2;

export function buildPalette({ colors: own, type }: Theme): Palette {
  const defaults = VSCODE_DEFAULTS[type];
  // With a background of its own, a theme's gaps are filled from its own colors instead.
  const colors = own["editor.background"] ? own : { ...defaults, ...own };

  /** The first of the colors that the theme sets and that can be seen. */
  const find = (...ids: string[]) =>
    ids.map((id) => colors[id]).find((color) => color !== undefined && !isTransparent(color));

  const page = flatten(find("editor.background") ?? defaults["editor.background"]!, defaults["editor.background"]!);
  const on = (background: string, ...ids: string[]) => {
    const color = find(...ids);
    return color && flatten(color, background);
  };

  const text = on(page, "editor.foreground", "foreground") ?? (contrast(page, "#ffffff") > contrast(page, "#000000") ? "#cccccc" : "#333333");
  const side = on(page, "sideBar.background") ?? mix(page, text, 0.04);
  const header = on(page, "titleBar.activeBackground", "activityBar.background") ?? side;
  // GitHub shows the page's text in boxes and menus, so a dark side bar beside a light page does not suit them.
  const forText = (color: string | undefined) => color !== undefined && contrast(text, color) >= enough(text, page);
  const faintBox = mix(page, text, 0.04);
  const box = contrast(side, page) >= 1.02 && forText(side) ? side : faintBox;
  const overlay = ["editorWidget.background", "menu.background", "dropdown.background"].map((id) => on(page, id)).find(forText) ?? box;
  const input = on(page, "input.background") ?? page;
  // GitHub draws far more borders than VS Code, so ones meant as an accent would be overwhelming.
  const border =
    on(page, "contrastBorder") ??
    ["panel.border", "sideBar.border", "editorGroup.border"]
      .map((id) => on(page, id))
      .find((color) => color !== undefined && contrast(color, page) < MAX_BORDER_CONTRAST) ??
    mix(page, text, 0.2);
  const link = on(page, "textLink.foreground", "terminal.ansiBlue") ?? defaults["textLink.foreground"]!;
  // VS Code marks what is in use in other ways too, so in many themes these colors are almost the same as the page.
  const line = (background: string, ...ids: string[]) =>
    ids.map((id) => on(background, id)).find((color) => color !== undefined && contrast(color, background) >= MIN_LINE_CONTRAST);
  const focus = line(page, "focusBorder") ?? link;
  const control = on(page, "button.secondaryBackground") ?? mix(page, text, 0.08);
  /** Text for a background of its own. */
  const textOn = (background: string, ...ids: string[]) => readable(on(background, ...ids) ?? text, [background]);

  // Some themes repeat the text color here, but GitHub relies on the two being different.
  const description = on(page, "descriptionForeground");
  const mutedText = description && description !== text ? description : mix(text, page, 0.2);

  const status = STATUS_DEFAULTS[type];
  const green = on(page, "terminal.ansiGreen", "gitDecoration.addedResourceForeground") ?? status.green;
  const red = on(page, "terminal.ansiRed", "errorForeground", "gitDecoration.deletedResourceForeground") ?? status.red;
  const purple = on(page, "terminal.ansiMagenta") ?? status.purple;
  const yellow = on(page, "terminal.ansiYellow", "editorWarning.foreground") ?? status.yellow;

  const selection = find("editor.selectionBackground");
  const added = diffColors(page, text, green, find("diffEditor.insertedLineBackground"), find("diffEditor.insertedTextBackground"));
  const removed = diffColors(page, text, red, find("diffEditor.removedLineBackground"), find("diffEditor.removedTextBackground"));

  return {
    page,
    text,
    mutedText,
    disabledText: on(page, "disabledForeground") ?? mix(text, page, 0.5),
    box,
    side,
    sideText: textOn(side, "sideBar.foreground"),
    header,
    headerText: textOn(header, "titleBar.activeForeground"),
    overlay,
    input,
    inputText: textOn(input, "input.foreground"),
    inputBorder: on(page, "input.border") ?? border,
    control,
    controlText: textOn(control, "button.secondaryForeground"),
    border,
    link,
    focus,
    activeTab: line(header, "tab.activeBorderTop", "tab.activeBorder", "panelTitle.activeBorder") ?? focus,
    selection: selection && forText(flatten(selection, page)) ? overText(selection, page, text) : withAlpha(link, 0.25),
    green,
    red,
    purple,
    yellow,
    onStatus: readableOnAll([green, red, purple, yellow, link]),
    addedLine: added.line,
    addedWord: added.word,
    removedLine: removed.line,
    removedWord: removed.word,
  };
}

/** The palette with other colors for what is good or added, and for what is bad or removed. */
export function withStatusColors(palette: Palette, { green, red }: Pick<Palette, "green" | "red">): Palette {
  const { page, text, purple, yellow, link } = palette;
  const added = diffColors(page, text, green);
  const removed = diffColors(page, text, red);
  return {
    ...palette,
    green,
    red,
    onStatus: readableOnAll([green, red, purple, yellow, link]),
    addedLine: added.line,
    addedWord: added.word,
    removedLine: removed.line,
    removedWord: removed.word,
  };
}

/** In files, GitHub draws the selection over the code instead of behind it. So it is as see-through as it can be with the same look, or more if the text needs it. */
function overText(selection: string, page: string, text: string): string {
  const color = seeThrough(selection, page);
  let share = 1;
  while (share > 0.2 && contrast(flatten(fade(color, share), text), flatten(fade(color, share), page)) < enough(text, page, 0.7)) share -= 0.1;
  return fade(color, share);
}

/** Changed words are drawn on top of changed lines, so they have to stand out from them. Both fade if they would hide the code. */
function diffColors(page: string, text: string, base: string, line?: string, word?: string): { line: string; word: string } {
  // Some themes, such as Nord, have blue for added words, which does not say that a whole line was added.
  const usual = word && hueDistance(word, base) < 90 ? word : withAlpha(base, 0.15);
  const flatLine = readable(flatten(line ?? usual, page), [text], enough(text, page), page);
  const flatWord = line && word ? flatten(word, flatLine) : mix(flatLine, base, 0.25);
  return { line: flatLine, word: readable(flatWord, [text], enough(text, page, 0.75), flatLine) };
}

function readableOnAll(backgrounds: string[]): string {
  const worst = (text: string) => Math.min(...backgrounds.map((background) => contrast(text, background)));
  return worst("#000000") >= worst("#ffffff") ? "#000000" : "#ffffff";
}

