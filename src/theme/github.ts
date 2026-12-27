/**
 * What depends on GitHub's variable names and markup. When GitHub changes, this is the file to update.
 * Only content/icons.ts knows GitHub's pages as well, to place the signs for changed files.
 * `npm run check:live` reports what no longer exists.
 *
 * GitHub's other color variables refer to the ones set here, so they do not need to be listed. That
 * has to hold for all of GitHub's themes: some use a fixed color where others use a reference.
 */
import { contrast, enough, flatten, isTransparent, mix, parseHex, readable, readableOn, withAlpha } from "./color";
import { defaultVariables } from "./defaults";
import type { Palette } from "./palette";
import { findTokenStyle } from "./syntax";
import type { Theme, TokenRule } from "./types";

export type Variables = Record<string, string>;

export const COLOR_MODE = "data-color-mode";

/** Has GitHub's own color mode, which is light, dark or auto, while a theme overrides it. */
export const GITHUB_MODE = "data-hubcoat-github-mode";

/** What decides whether the page is light or dark, besides the operating system. */
export const MODE_ATTRIBUTES = [COLOR_MODE, GITHUB_MODE, "data-light-theme", "data-dark-theme"];

export function isLight(root: HTMLElement, systemIsLight: boolean): boolean {
  const mode = root.getAttribute(COLOR_MODE);
  const light = mode === "light" || (mode !== "dark" && systemIsLight);
  if (root.hasAttribute(GITHUB_MODE)) return light;
  // On GitHub, a dark theme can also be chosen for the light mode, and the other way around.
  const theme = root.getAttribute(light ? "data-light-theme" : "data-dark-theme");
  return theme ? theme.startsWith("light") : light;
}

export const HEADER_SELECTORS = [".AppHeader", ".GlobalNav"];
export const SIDE_BAR_SELECTORS = [
  // File trees: next to a file, and in the new and old versions of a pull request's changed files.
  // The pull request's right column, with its reviewers and labels, is in the same container.
  "#repos-file-tree-sidebar",
  '#diff-comparison-viewer-container [class*="PageLayout-PaneWrapper"]:not([data-position="end"])',
  "file-tree",
  // The file tree of a commit.
  '[class*="PageLayout-PaneWrapper"]:has(#diff_file_tree)',
  // The left column of the dashboard.
  ".feed-left-sidebar",
];
export const INPUT_SELECTORS = [
  // Its text is transparent, and lies over a copy with colored filters.
  ".FormControl-input:not(.QueryBuilder-Input)",
  ".FormControl-select",
  ".FormControl-textarea",
  ".form-control",
  '[class*="TextInputBaseWrapper"]',
  ".QueryBuilder-StyledInput",
  "div:has(> .styled-input-container)",
];

/** The sign for the result of the checks beside a commit. GitHub gives it the color of filled labels, which can be too weak for a sign. */
export const CHECKS_SELECTOR = '[class*="ChecksStatusBadgeIconButton"]';
/** The dot for unread notifications on Gist, which has a fixed blue. */
export const GIST_UNREAD_SELECTOR = ".mail-status.unread";

/** Marks the pages of someone who is signed in. */
export const SIGNED_IN_SELECTOR = 'meta[name="user-login"]:not([content=""])';
/** GitHub's product pages are always light or always dark, whatever the user has chosen. */
export const FIXED_MODE_SELECTOR = "body.marketing-stack";

export const DEFAULT_BUTTON_SELECTORS = [
  '[class*="prc-Button-ButtonBase"][data-variant="default"]',
  ".Button--secondary",
  // GitHub's oldest buttons. The others with this class have no background, or another one.
  ".btn:not(.btn-primary, .btn-danger, .btn-outline, .btn-invisible, .btn-link, .btn-octicon, .ellipsis-expander, .color-bg-default, .Button)",
  ".date-input-native",
];

/** For warnings, between attention and danger. */
const severe = (p: Palette) => mix(p.yellow, p.red, 0.5);

/** GitHub's variables for text that tells a status or a link. They keep the theme's color wherever it can be read. */
function coloredText(p: Palette, backgrounds: string[]): Variables {
  const text = (color: string) => readable(color, backgrounds);
  return {
    "--fgColor-accent": text(p.link),
    "--fgColor-success": text(p.green),
    "--fgColor-danger": text(p.red),
    "--fgColor-done": text(p.purple),
    "--fgColor-attention": text(p.yellow),
    "--fgColor-severe": text(severe(p)),
    "--fgColor-sponsors": text(p.purple),
  };
}

/** How much of a color the page can take, up to the given share, with all the texts still readable on it. */
function tintShare(page: string, color: string, texts: string[], most: number): number {
  let share = most;
  while (share > 0.05 && texts.some((text) => contrast(text, mix(page, color, share)) < enough(text, page, 0.9))) share -= 0.01;
  return share;
}

/** Marks a row in a page, box or menu, only as strongly as its secondary text allows. */
function highlight(surfaces: string[], text: string, mutedText: string, most: number): string {
  return withAlpha(text, Math.min(...surfaces.map((surface) => tintShare(surface, text, [mutedText], most))));
}

/** Fades a background into the page as far as needed to read the text on it. */
function behind(background: string, text: string, { page }: Palette): string {
  return readable(background, [text], enough(text, page), page);
}

export function pageVariables(p: Palette): Variables {
  // Where GitHub shows colored and secondary text, apart from tints, which fade instead.
  const surfaces = [p.page, p.box, p.overlay];
  const colored = coloredText(p, surfaces);
  const [link, red] = [colored["--fgColor-accent"]!, colored["--fgColor-danger"]!];
  // GitHub has far more secondary text than VS Code. It always stays fainter than the page's text.
  const mutedText = readable(p.mutedText, surfaces, enough(p.text, p.page), p.text);
  const tint = (color: string, text = color, most = 0.15) => mix(p.page, color, tintShare(p.page, color, [text, link, mutedText, p.text], most));
  const control = contrast(p.text, mix(p.control, p.text, 0.14)) >= enough(p.text, p.page) ? p.control : mix(p.page, p.text, 0.08);
  const neutral = tintShare(p.page, p.text, [link, mutedText], 0.12);
  const mutedBorder = (color: string) => withAlpha(color, 0.4);
  // Text on these is the same color as on the status colors, so they must suit it too.
  const lightText = p.onStatus === "#ffffff";
  const [darker, lighter] = readableOn(p.page) === "#ffffff" ? [p.page, p.text] : [p.text, p.page];
  const emphasis = lightText ? mix(darker, lighter, 0.1) : mix(lighter, darker, 0.1);
  const neutralEmphasis = lightText ? mix(darker, lighter, 0.25) : mix(lighter, darker, 0.25);

  // All of these have the same text, so the ones it cannot be read on have to give way.
  const fill = (color: string) => readable(color, [p.onStatus]);

  return {
    ...areaVariables({ background: p.page, text: p.text, mutedText, border: p.border }),
    "--control-transparent-bgColor-hover": highlight(surfaces, p.text, mutedText, 0.08),
    "--control-transparent-bgColor-active": highlight(surfaces, p.text, mutedText, 0.14),
    "--control-transparent-bgColor-selected": highlight(surfaces, p.text, mutedText, 0.12),
    ...colored,
    "--bgColor-muted": p.box,
    "--bgColor-neutral-muted": withAlpha(p.text, neutral),
    // Fills the main area of pages such as the dashboard, which VS Code would call the editor.
    "--bgColor-inset": p.page,
    "--bgColor-disabled": mix(p.page, p.text, 0.08),
    "--bgColor-emphasis": fill(emphasis),
    "--bgColor-inverse": p.text,
    "--bgColor-neutral-emphasis": fill(neutralEmphasis),
    "--bgColor-accent-emphasis": fill(p.link),
    "--bgColor-accent-muted": tint(p.link, link),
    "--bgColor-success-emphasis": fill(p.green),
    "--bgColor-success-muted": tint(p.green, colored["--fgColor-success"]),
    "--bgColor-danger-emphasis": fill(p.red),
    "--bgColor-danger-muted": tint(p.red, red),
    "--bgColor-done-emphasis": fill(p.purple),
    "--bgColor-done-muted": tint(p.purple, colored["--fgColor-done"]),
    "--bgColor-attention-emphasis": fill(p.yellow),
    "--bgColor-attention-muted": tint(p.yellow, colored["--fgColor-attention"]),
    "--bgColor-severe-emphasis": fill(severe(p)),
    "--bgColor-severe-muted": tint(severe(p), colored["--fgColor-severe"]),
    "--bgColor-sponsors-emphasis": fill(p.purple),
    "--bgColor-sponsors-muted": tint(p.purple, colored["--fgColor-sponsors"]),

    "--fgColor-disabled": readable(p.disabledText, [p.page], 2.5, p.text),
    "--fgColor-neutral": mutedText,
    "--fgColor-onEmphasis": p.onStatus,
    "--fgColor-onInverse": p.page,

    "--borderColor-emphasis": mix(p.border, p.text, 0.4),
    "--borderColor-disabled": withAlpha(p.text, 0.1),
    "--borderColor-translucent": withAlpha(p.text, 0.15),
    "--borderColor-neutral-emphasis": neutralEmphasis,
    "--borderColor-accent-emphasis": p.focus,
    "--borderColor-accent-muted": mutedBorder(p.focus),
    "--borderColor-success-emphasis": p.green,
    "--borderColor-success-muted": mutedBorder(p.green),
    "--borderColor-danger-emphasis": p.red,
    "--borderColor-danger-muted": mutedBorder(p.red),
    "--borderColor-done-emphasis": p.purple,
    "--borderColor-done-muted": mutedBorder(p.purple),
    "--borderColor-attention-emphasis": p.yellow,
    "--borderColor-attention-muted": mutedBorder(p.yellow),
    "--borderColor-severe-emphasis": severe(p),
    "--borderColor-severe-muted": mutedBorder(severe(p)),
    "--borderColor-sponsors-emphasis": p.purple,
    "--borderColor-sponsors-muted": mutedBorder(p.purple),

    // The contribution graph, from a day without any to the busiest ones.
    "--contribution-default-bgColor-0": mix(p.page, p.text, 0.08),
    "--contribution-default-bgColor-1": mix(p.page, p.green, 0.25),
    "--contribution-default-bgColor-2": mix(p.page, p.green, 0.5),
    "--contribution-default-bgColor-3": mix(p.page, p.green, 0.75),
    "--contribution-default-bgColor-4": p.green,

    "--overlay-bgColor": p.overlay,
    "--overlay-backdrop-bgColor": withAlpha(mix(p.page, "#000000", 0.5), 0.5),
    "--selection-bgColor": p.selection,
    "--highlight-neutral-bgColor": tint(p.yellow),
    "--skeletonLoader-bgColor": withAlpha(p.text, 0.1),
    "--sideNav-bgColor-selected": mix(p.page, p.text, 0.08),
    "--underlineNav-borderColor-active": p.activeTab,
    "--treeViewItem-leadingVisual-iconColor-rest": readable(p.link, surfaces, 3),
    "--avatarStack-fade-bgColor-default": mix(p.page, p.text, 0.2),
    "--avatarStack-fade-bgColor-muted": mix(p.box, p.text, 0.15),

    "--header-bgColor": p.header,
    "--header-fgColor-default": p.headerText,
    "--header-fgColor-logo": p.headerText,
    "--header-borderColor-divider": mix(p.header, p.headerText, 0.3),
    "--headerSearch-bgColor": p.header,
    "--headerSearch-borderColor": mix(p.header, p.headerText, 0.3),

    // GitHub has the page's text on these, so they cannot always be like the theme's buttons.
    "--control-bgColor-rest": control,
    "--control-bgColor-hover": behind(mix(control, p.text, 0.08), p.text, p),
    "--control-bgColor-active": behind(mix(control, p.text, 0.14), p.text, p),
    "--control-fgColor-rest": p.text,
    "--button-default-bgColor-rest": p.control,
    "--button-default-bgColor-hover": mix(p.control, p.controlText, 0.08),
    "--button-default-bgColor-active": mix(p.control, p.controlText, 0.14),
    // Also for buttons without a background. The others have their own, from `buttonVariables`.
    "--button-default-fgColor-rest": p.text,
    "--control-checked-bgColor-hover": mix(p.link, p.onStatus, 0.1),
    "--control-checked-bgColor-active": mix(p.link, p.onStatus, 0.2),
    "--control-danger-bgColor-active": withAlpha(p.red, 0.25),
    "--controlTrack-bgColor-rest": mix(p.page, p.text, 0.12),
    "--controlTrack-bgColor-hover": mix(p.page, p.text, 0.16),
    "--controlTrack-bgColor-active": mix(p.page, p.text, 0.2),
    "--controlTrack-fgColor-rest": mutedText,
    "--controlKnob-bgColor-rest": p.page,
    "--controlKnob-bgColor-checked": p.page,
    "--selectMenu-bgColor-active": tint(p.link, link),

    ...primaryButtonVariables(p),
    ...otherButtonVariables(p, { link, red, mutedText }),
    ...variablesFixedBySomeThemes(p, { link, red, mutedText }),

    "--diffBlob-additionLine-bgColor": p.addedLine,
    "--diffBlob-additionNum-bgColor": behind(mix(p.addedLine, p.green, 0.15), p.text, p),
    "--diffBlob-additionWord-bgColor": p.addedWord,
    "--diffBlob-deletionLine-bgColor": p.removedLine,
    "--diffBlob-deletionNum-bgColor": behind(mix(p.removedLine, p.red, 0.15), p.text, p),
    "--diffBlob-deletionWord-bgColor": p.removedWord,
    "--diffBlob-hunkNum-bgColor-rest": tint(p.link, link, 0.25),
    "--diffBlob-hunkLine-bgColor": tint(p.link, link),
    "--reactionButton-selected-bgColor-rest": tint(p.link, link),
    "--reactionButton-selected-bgColor-hover": tint(p.link, link, 0.25),
    "--button-inactive-bgColor": mix(p.page, p.text, neutral),
  };
}

export function headerVariables(p: Palette): Variables {
  return areaWithControls(p.header, p.headerText);
}

export function sideBarVariables(p: Palette): Variables {
  return { ...areaWithControls(p.side, p.sideText), ...sideBarColors(p) };
}

export function sideBarColors(p: Palette): Variables {
  return { ...coloredText(p, [p.side]), "--treeViewItem-leadingVisual-iconColor-rest": readable(p.link, [p.side], 3) };
}

/** Text fields can be dark on a light page, or the other way around. */
export function inputVariables(p: Palette): Variables {
  const faint = faintText(p.inputText, p.input);
  return {
    // Set through GitHub's variables, so its borders for invalid and focused inputs still show.
    "--borderColor-default": p.inputBorder,
    "--control-borderColor-rest": p.inputBorder,
    "--fgColor-default": p.inputText,
    "--fgColor-muted": faint,
    "--control-fgColor-placeholder": faint,
    "--control-iconColor-rest": faint,
    "--button-invisible-iconColor-rest": faint,
  };
}

/** Buttons can have a color that the page's text and icons cannot be seen on. Counters use the page's text too. */
export function buttonVariables(p: Palette): Variables {
  // Shaded away from the text, which can only be read better that way.
  const counter = withAlpha(readableOn(p.controlText), 0.12);
  return {
    ...buttonIcons(p),
    "--bgColor-neutral-muted": counter,
    "--buttonCounter-default-bgColor-rest": counter,
    "--button-default-fgColor-rest": `var(${AREA_BUTTON_TEXT}, ${p.controlText})`,
    "--fgColor-default": "var(--button-default-fgColor-rest)",
    "--fgColor-muted": "var(--button-default-fgColor-rest)",
  };
}

/** The status colors of icons in buttons. */
export function buttonIcons(p: Palette): Variables {
  const icon = (color: string) => readable(color, [p.control], 3);
  return {
    "--fgColor-success": icon(p.green),
    "--fgColor-open": icon(p.green),
    "--fgColor-sponsors": icon(p.purple),
    "--button-star-iconColor": icon(p.yellow),
  };
}

/** The only variable that is not GitHub's. The header and the side bar have buttons in their own colors. */
const AREA_BUTTON_TEXT = "--hubcoat-button-fgColor";

function faintText(text: string, background: string): string {
  return readable(mix(text, background, 0.2), [background], undefined, text);
}

/**
 * An area with its own background inside the page. Variables that refer to others were already
 * worked out for the page, so the ones used in such areas have to be set again.
 */
function areaWithControls(background: string, text: string): Variables {
  const border = mix(background, text, 0.2);
  const control = mix(background, text, 0.08);
  const faint = faintText(text, background);
  return {
    ...areaVariables({ background, text, mutedText: faint, border }),
    "--bgColor-muted": background,
    "--bgColor-inset": background,
    "--control-bgColor-rest": control,
    "--control-fgColor-rest": text,
    "--control-iconColor-rest": faint,
    "--control-fgColor-placeholder": faint,
    "--control-borderColor-rest": border,
    "--button-default-bgColor-rest": control,
    "--button-default-bgColor-hover": mix(background, text, 0.14),
    "--button-default-bgColor-active": mix(background, text, 0.2),
    "--button-default-fgColor-rest": text,
    [AREA_BUTTON_TEXT]: text,
    "--button-default-borderColor-rest": border,
    "--button-invisible-fgColor-rest": text,
    "--button-invisible-iconColor-rest": faint,
    "--button-invisible-fgColor-hover": text,
    "--button-invisible-iconColor-hover": faint,
  };
}

function areaVariables(area: { background: string; text: string; mutedText: string; border: string }): Variables {
  return {
    "--bgColor-default": area.background,
    "--bgColor-neutral-muted": withAlpha(area.text, 0.12),
    "--fgColor-default": area.text,
    "--fgColor-muted": area.mutedText,
    "--borderColor-default": area.border,
    "--borderColor-muted": withAlpha(area.border, 0.7),
    "--control-transparent-bgColor-hover": withAlpha(area.text, 0.08),
    "--control-transparent-bgColor-active": withAlpha(area.text, 0.14),
    "--control-transparent-bgColor-selected": withAlpha(area.text, 0.12),
  };
}

function primaryButtonVariables(p: Palette): Variables {
  const text = readableOn(p.green);
  // Shading away from the text color keeps the text as readable as it was.
  const shade = text === "#000000" ? "#ffffff" : "#000000";
  return {
    "--button-primary-bgColor-rest": p.green,
    "--button-primary-bgColor-hover": mix(p.green, shade, 0.12),
    "--button-primary-bgColor-active": mix(p.green, shade, 0.2),
    "--button-primary-bgColor-disabled": mix(p.page, p.green, 0.4),
    "--button-primary-fgColor-rest": text,
    "--button-primary-fgColor-disabled": withAlpha(readableOn(mix(p.page, p.green, 0.4)), 0.6),
    "--button-primary-iconColor-rest": text,
    "--button-primary-shadow-selected": "none",
    "--buttonCounter-primary-bgColor-rest": withAlpha(text, 0.15),
    "--buttonKeybindingHint-primary-bgColor-disabled": withAlpha(text, 0.1),
  };
}

/** The text colors of the page that can be read everywhere on it. */
type ReadableText = Record<"link" | "red" | "mutedText", string>;

function otherButtonVariables(p: Palette, { link, red, mutedText }: ReadableText): Variables {
  const onRed = readableOn(p.red);
  const onLink = readableOn(p.link);
  return {
    "--button-default-shadow-resting": "none",
    "--button-inactive-fgColor": mutedText,
    // The theme's red is meant for its page, and can be hard to read on its button color.
    "--button-danger-bgColor-rest": p.page,
    "--button-danger-fgColor-rest": red,
    "--button-danger-fgColor-hover": onRed,
    "--button-danger-fgColor-active": onRed,
    "--button-danger-fgColor-disabled": withAlpha(p.red, 0.5),
    "--button-danger-iconColor-hover": onRed,
    "--button-danger-bgColor-hover": p.red,
    "--button-danger-bgColor-active": mix(p.red, onRed === "#000000" ? "#ffffff" : "#000000", 0.15),
    "--button-danger-shadow-selected": "none",
    "--buttonCounter-danger-bgColor-rest": withAlpha(p.red, 0.1),
    "--buttonCounter-danger-bgColor-hover": withAlpha(onRed, 0.2),
    "--buttonCounter-danger-bgColor-disabled": withAlpha(p.red, 0.05),
    "--buttonCounter-danger-fgColor-rest": red,
    "--buttonCounter-danger-fgColor-hover": onRed,
    "--buttonCounter-danger-fgColor-disabled": withAlpha(p.red, 0.5),
    "--button-outline-fgColor-hover": onLink,
    "--button-outline-fgColor-active": onLink,
    "--button-outline-fgColor-disabled": withAlpha(p.link, 0.5),
    "--button-outline-bgColor-hover": p.link,
    "--button-outline-bgColor-active": mix(p.link, onLink === "#000000" ? "#ffffff" : "#000000", 0.15),
    "--button-outline-shadow-selected": "none",
    "--buttonCounter-outline-bgColor-rest": withAlpha(p.link, 0.1),
    "--buttonCounter-outline-bgColor-hover": withAlpha(onLink, 0.2),
    "--buttonCounter-outline-bgColor-disabled": withAlpha(p.link, 0.05),
    "--buttonKeybindingHint-default-bgColor-rest": p.page,
    "--buttonKeybindingHint-inactive-bgColor": mix(p.page, p.text, 0.08),
    "--reactionButton-selected-fgColor-hover": link,
  };
}

/** Can be seen on the page and its labels, and also on its buttons unless they are too different from it. */
function focusOutline({ focus, page, box, text, control }: Palette): string {
  const everywhere = readable(focus, [page, box, mix(page, text, 0.12), control], 3);
  return contrast(everywhere, control) >= 3 ? everywhere : readable(focus, [page, box], 3);
}

/** GitHub's light theme makes these refer to other variables, but its dark or high-contrast ones do not. */
function variablesFixedBySomeThemes(p: Palette, { link, red, mutedText }: ReadableText): Variables {
  const onRed = readableOn(p.red);
  return {
    "--focus-outline-color": focusOutline(p),
    "--borderColor-neutral-muted": withAlpha(p.border, 0.7),
    "--overlay-borderColor": withAlpha(p.border, 0.7),
    "--timelineBadge-bgColor": p.box,
    "--menu-bgColor-active": withAlpha(p.text, 0.08),
    "--progressBar-bgColor-neutral": mutedText,
    "--progressBar-track-borderColor": withAlpha(p.border, 0),
    "--codeMirror-selection-bgColor": p.selection,

    "--control-borderColor-disabled": withAlpha(p.text, 0.1),
    "--control-borderColor-selected": p.control,
    "--control-danger-fgColor-hover": red,
    "--control-checked-fgColor-disabled": p.onStatus,
    "--control-checked-borderColor-rest": p.link,
    "--control-checked-borderColor-hover": mix(p.link, p.onStatus, 0.1),
    "--control-checked-borderColor-active": mix(p.link, p.onStatus, 0.2),
    "--controlTrack-borderColor-rest": p.border,

    "--button-primary-borderColor-rest": withAlpha(p.text, 0.15),
    "--button-primary-borderColor-disabled": mix(p.page, p.green, 0.4),
    "--button-danger-borderColor-hover": withAlpha(p.text, 0.15),
    "--button-danger-borderColor-active": withAlpha(p.text, 0.15),
    "--button-outline-fgColor-rest": link,
    "--button-outline-bgColor-rest": p.page,
    "--button-outline-borderColor-hover": withAlpha(p.text, 0.15),
    "--button-invisible-bgColor-hover": withAlpha(p.text, 0.08),
    "--button-invisible-bgColor-active": withAlpha(p.text, 0.14),
    "--button-invisible-iconColor-hover": mutedText,
    "--button-invisible-fgColor-hover": p.text,
    "--buttonCounter-default-bgColor-rest": withAlpha(readableOn(p.controlText), 0.12),
    "--buttonCounter-outline-fgColor-rest": link,
    "--buttonCounter-outline-fgColor-hover": readableOn(p.link),
    "--buttonCounter-outline-fgColor-disabled": withAlpha(p.link, 0.5),
    "--buttonKeybindingHint-primary-borderColor-rest": withAlpha(readableOn(p.green), 0.1),
    "--buttonKeybindingHint-danger-bgColor-hover": withAlpha(onRed, 0.2),
    "--buttonKeybindingHint-danger-bgColor-active": withAlpha(onRed, 0.4),
    "--buttonKeybindingHint-danger-borderColor-hover": withAlpha(onRed, 0.1),
  };
}

/** One of the colors that programs can use in the logs of GitHub Actions. */
export interface LogColor {
  /** GitHub's variable for it. */
  name: string;
  /** GitHub's class for a background in it. */
  background: string;
  color: string;
}

/** GitHub's short names for them in its classes. */
const LOG_COLORS = { black: "b", red: "r", green: "g", yellow: "y", blue: "bl", magenta: "m", cyan: "c", white: "w" };

/** The theme's colors for a terminal, or GitHub's where the theme has none. */
export function logColors({ colors, type }: Theme, { page }: Palette): LogColor[] {
  const defaults = defaultVariables(type);
  const find = (id: string, github: string) => {
    const own = colors[id];
    return own && !isTransparent(own) ? flatten(own, page) : parseHex(defaults[github])!;
  };
  return [
    ...Object.entries(LOG_COLORS).flatMap(([name, short]) => {
      const title = name[0]!.toUpperCase() + name.slice(1);
      return [
        { name: `--color-ansi-${name}`, background: `.ansibg-${short}`, color: find(`terminal.ansi${title}`, `--ansi-${name}`) },
        { name: `--color-ansi-${name}-bright`, background: `.ansibg-${short}-br`, color: find(`terminal.ansiBright${title}`, `--ansi-${name}Bright`) },
      ];
    }),
    // Terminals have no gray of its own: it is what they call bright black.
    { name: "--color-ansi-gray", background: ".ansibg-gr", color: find("terminal.ansiBrightBlack", "--ansi-gray") },
  ];
}

/** For text on the page. As in VS Code, it always stays readable, such as black in a dark theme. */
export function logVariables(colors: LogColor[], { page }: Palette): Variables {
  return Object.fromEntries(colors.map(({ name, color }) => [name, readable(color, [page])]));
}

/** Text that has a color of its own inside a colored background. */
export const LOG_TEXT_ON_COLOR = '[class*="ansibg-"] [class*="ansifg-"]:not([class*="ansibg-"])';

/** GitHub's own fonts for code, used when the chosen one is not installed. */
export const GITHUB_CODE_FONTS = 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/** Code and its line numbers. File paths, hashes and branch names have other classes. */
export const CODE_SELECTORS = [
  // Files and blame. The second one is the invisible layer that text is selected in.
  ".react-code-text",
  ".react-blob-print-hide",
  // Diffs, in the older and the newer version of GitHub's pages.
  ".blob-code",
  ".blob-code-inner",
  ".blob-num",
  ".diff-text-cell",
  ".diff-text",
  ".diff-line-number",
  // "Files changed" in a pull request, which looks different to signed-in users.
  '[class*="diffText__"]',
  '[class*="diffHunkText__"]',
  '[class*="newDiffLineNumber__"]',
  // Code blocks in comments and README files.
  ".markdown-body pre",
  // Editors. The first one leaves out the editor's search box and help text.
  ".cm-scroller",
  ".CodeMirror",
  ".file-editor-textarea",
];

/** A line in the logs of GitHub Actions, with its number. */
export const LOG_SELECTOR = ".CheckStep-line";

/** Code within sentences and titles, but not hashes, which are links, or titles of commits, which are code elements. */
export const INLINE_CODE_SELECTORS = [
  ".markdown-body :is(code, tt, samp):not(.commit-link *)",
  "h1 code",
  ".markdown-title code:not(code code)",
  '[class*="inlineCodeTitle__"] code',
  '[class*="titleLink__"] code',
];

interface SyntaxCategory {
  /** The end of the variable name, after "--prettylights-syntax-". */
  variable: string;
  /** Used for font styles. */
  selectors: string[];
  /** TextMate scopes that stand for this category, in order of preference. */
  scopes: string[];
  fallback?: (palette: Palette) => string;
}

const SYNTAX: SyntaxCategory[] = [
  { variable: "comment", selectors: [".pl-c"], scopes: ["comment.line", "comment.block"], fallback: (p) => p.mutedText },
  { variable: "constant", selectors: [".pl-c1"], scopes: ["constant.numeric", "constant.language", "constant.other", "support.constant"] },
  { variable: "entity", selectors: [".pl-e", ".pl-en"], scopes: ["entity.name.function", "support.function", "entity.name.type", "entity.name"] },
  { variable: "entityTag", selectors: [".pl-ent"], scopes: ["entity.name.tag", "entity.name"] },
  { variable: "storageModifierImport", selectors: [".pl-smi"], scopes: ["variable.other.readwrite", "storage.modifier.import"] },
  { variable: "keyword", selectors: [".pl-k"], scopes: ["keyword.control", "storage.type", "keyword.operator"] },
  { variable: "string", selectors: [".pl-s", ".pl-pds"], scopes: ["string.quoted.double", "string.quoted.single"] },
  { variable: "stringRegexp", selectors: [".pl-sr .pl-cce"], scopes: ["string.regexp", "constant.character.escape"] },
  { variable: "variable", selectors: [".pl-v", ".pl-smw"], scopes: ["variable.parameter", "variable.other.readwrite"] },
  { variable: "bracketHighlighterAngle", selectors: [".pl-ba"], scopes: ["punctuation.definition.tag"], fallback: (p) => p.mutedText },
  { variable: "bracketHighlighterUnmatched", selectors: [".pl-bu"], scopes: ["invalid.illegal"], fallback: (p) => p.red },
  { variable: "constantOtherReferenceLink", selectors: [".pl-corl"], scopes: ["constant.other.reference.link", "string.other.link", "markup.underline.link"], fallback: (p) => p.link },
  { variable: "markup-heading", selectors: [".pl-mh", ".pl-ms"], scopes: ["markup.heading", "entity.name.section"], fallback: (p) => p.link },
  { variable: "markup-bold", selectors: [".pl-mb"], scopes: ["markup.bold"] },
  { variable: "markup-italic", selectors: [".pl-mi"], scopes: ["markup.italic"] },
  { variable: "markup-list", selectors: [".pl-ml"], scopes: ["markup.list", "punctuation.definition.list.begin.markdown", "beginning.punctuation.definition.list.markdown"] },
  { variable: "markup-inserted-text", selectors: [".pl-mi1"], scopes: ["markup.inserted"], fallback: (p) => p.green },
  { variable: "markup-deleted-text", selectors: [".pl-md"], scopes: ["markup.deleted"], fallback: (p) => p.red },
  { variable: "markup-changed-text", selectors: [".pl-mc"], scopes: ["markup.changed"], fallback: (p) => p.yellow },
  { variable: "metaDiffRange", selectors: [".pl-mdr"], scopes: ["meta.diff.range"], fallback: (p) => p.purple },
];

/** GitHub's code editor has a few variables of its own. */
const EDITOR_SYNTAX: Record<string, string> = {
  comment: "comment",
  constant: "constant",
  entity: "entity",
  keyword: "keyword",
  storage: "keyword",
  string: "string",
  support: "constant",
  variable: "variable",
};

const FONT_STYLE_CSS: Record<string, [property: string, value: string]> = {
  italic: ["font-style", "italic"],
  bold: ["font-weight", "bold"],
  underline: ["text-decoration-line", "underline"],
  strikethrough: ["text-decoration-line", "line-through"],
};

export function syntaxStyles(rules: TokenRule[], p: Palette) {
  const variables: Variables = {
    "--prettylights-syntax-carriageReturn-text": p.onStatus,
    "--prettylights-syntax-carriageReturn-bg": readable(p.red, [p.onStatus]),
    "--prettylights-syntax-markup-ignored-text": p.mutedText,
    "--prettylights-syntax-markup-ignored-bg": behind(p.box, p.mutedText, p),
    "--prettylights-syntax-sublimeLinterGutterMark": p.mutedText,
  };
  const fontRules: { selectors: string[]; declarations: Variables }[] = [];

  for (const { variable, selectors, scopes, fallback } of SYNTAX) {
    const style = findTokenStyle(rules, scopes);
    variables[`--prettylights-syntax-${variable}`] = style.foreground ?? fallback?.(p) ?? p.text;

    const declarations: Variables = {};
    for (const name of style.fontStyle?.split(" ") ?? []) {
      const [property, value] = FONT_STYLE_CSS[name] ?? [];
      if (property && value) declarations[property] = declarations[property] ? `${declarations[property]} ${value}` : value;
    }
    if (Object.keys(declarations).length > 0) fontRules.push({ selectors, declarations });
  }
  for (const [name, background] of [["inserted", p.addedLine], ["deleted", p.removedLine], ["changed", mix(p.page, p.yellow, 0.15)]] as const) {
    variables[`--prettylights-syntax-markup-${name}-bg`] = behind(background, variables[`--prettylights-syntax-markup-${name}-text`]!, p);
  }
  for (const [name, source] of Object.entries(EDITOR_SYNTAX)) {
    variables[`--codeMirror-syntax-fgColor-${name}`] = variables[`--prettylights-syntax-${source}`]!;
  }
  return { variables, fontRules };
}

/** GitHub's icons for files in a tree of changes, with the sign on each (as a path, 10 units wide) and its color. */
export const CHANGED_FILE_ICONS = {
  "octicon-file-added": { sign: "M5 1v8M1 5h8", color: "var(--fgColor-success)" },
  "octicon-file-diff": { sign: "M5 .8v5.6M2.2 3.6h5.6M2.2 9h5.6", color: "var(--fgColor-attention)" },
  "octicon-file-removed": { sign: "M1 5h8", color: "var(--fgColor-danger)" },
  "octicon-file-moved": { sign: "M1 5h8M5.8 1.8 9 5 5.8 8.2", color: "var(--fgColor-muted)" },
};

/**
 * GitHub's icons for a file, a folder, an open folder and a changed file. Links and submodules have other icons, which
 * say more than that and are left alone.
 */
export const FILE_ICON_SELECTOR = `svg:is(.octicon-file, .octicon-file-directory-fill, .octicon-file-directory-open-fill, ${Object.keys(CHANGED_FILE_ICONS).map((name) => `.${name}`).join(", ")})`;

const CHANGED_FILE_SELECTOR = [
  ...Object.keys(CHANGED_FILE_ICONS).map((name) => `.${name}`),
  // GitHub's older page for pull requests, which it still shows without signing in. It has the sign at the end of the row.
  '[role="treeitem"][data-tree-entry-type="file"] .octicon-file',
].join(", ");

export function isChangedFile(icon: Element): boolean {
  return icon.matches(CHANGED_FILE_SELECTOR);
}

/** The file or folder that an icon stands for in a list, a tree or search results. Null for icons anywhere else. */
export function listedItem(icon: Element): { path: string; folder: boolean; open: boolean } | null {
  const row = icon.closest("[role=treeitem], [role=option], tr");
  if (!row) return null;
  const open = icon.classList.contains("octicon-file-directory-open-fill");
  const folder = open || icon.classList.contains("octicon-file-directory-fill");
  const label = labelOf(icon, row);
  // The row that leads to the parent folder.
  if (label === "..") return { path: "", folder, open };

  const isTreeItem = row.getAttribute("role") === "treeitem";
  const link = isTreeItem ? null : row.closest<HTMLAnchorElement>("a") ?? row.querySelector<HTMLAnchorElement>(`a[href*="/${folder ? "tree" : "blob"}/"]`);
  const path = isTreeItem ? row.id.replace(/-item$/, "") : link && pathOf(link);
  // Not a list of files.
  if (!label || path === null) return null;
  // The label is only the name or a part of the path, but always right.
  return { path: path.endsWith(label) ? path : label, folder, open };
}

/** The text beside an icon. Rows of open folders also have the rows in them, which are further away. */
function labelOf(icon: Element, row: Element): string {
  for (let element = icon.parentElement; element; element = element.parentElement) {
    // GitHub puts invisible characters where long paths can break.
    const text = element.textContent.replaceAll("\u200b", "").trim();
    if (text || element === row) return text;
  }
  return "";
}

/** The path in a link such as "/owner/repository/blob/main/src/index.ts". It starts with the branch. */
function pathOf(link: HTMLAnchorElement): string {
  const path = link.pathname.split("/").slice(4).join("/");
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
