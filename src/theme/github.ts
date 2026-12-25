/**
 * Everything that depends on GitHub's variable names and markup. When GitHub changes, this is the
 * file to update. `npm run check:live` reports variables that no longer exist.
 *
 * GitHub's other color variables refer to the ones set here, so they do not need to be listed. That
 * has to hold for all of GitHub's themes: some use a fixed color where others use a reference.
 */
import { contrast, MIN_TEXT_CONTRAST, mix, readable, readableOn, withAlpha } from "./color";
import type { Palette } from "./palette";
import { findTokenStyle } from "./syntax";
import type { TokenRule } from "./types";

export type Variables = Record<string, string>;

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

/** Marks the pages of someone who is signed in. */
export const SIGNED_IN_SELECTOR = 'meta[name="user-login"]:not([content=""])';
/** GitHub's product pages are always light or always dark, whatever the user has chosen. */
export const FIXED_MODE_SELECTOR = "body.marketing-stack";

export const DEFAULT_BUTTON_SELECTORS = ['[class*="prc-Button-ButtonBase"][data-variant="default"]', ".Button--secondary"];

export function pageVariables(p: Palette): Variables {
  const muted = (color: string) => mix(p.page, color, 0.15);
  const mutedBorder = (color: string) => withAlpha(color, 0.4);
  // Text on these is the same color as on the status colors, so they must suit it too.
  const lightText = p.onStatus === "#ffffff";
  const [darker, lighter] = readableOn(p.page) === "#ffffff" ? [p.page, p.text] : [p.text, p.page];
  const emphasis = lightText ? mix(darker, lighter, 0.1) : mix(lighter, darker, 0.1);
  const neutralEmphasis = lightText ? mix(darker, lighter, 0.25) : mix(lighter, darker, 0.25);

  // Code blocks and striped tables need a background of their own, even if the theme's side bar has none.
  const box = contrast(p.side, p.page) < 1.02 ? mix(p.page, p.text, 0.04) : p.side;
  const statusText = (color: string) => readable(color, [p.page, box]);
  // GitHub has far more secondary text than VS Code. It always stays fainter than the page's text.
  const mutedText = readable(p.mutedText, [p.page, box], Math.min(MIN_TEXT_CONTRAST, contrast(p.text, p.page) * 0.85), p.text);

  return {
    ...areaVariables({ background: p.page, text: p.text, mutedText, border: p.border }),
    "--bgColor-muted": box,
    // Fills the main area of pages such as the dashboard, which VS Code would call the editor.
    "--bgColor-inset": p.page,
    "--bgColor-disabled": mix(p.page, p.text, 0.08),
    "--bgColor-emphasis": emphasis,
    "--bgColor-inverse": p.text,
    "--bgColor-neutral-emphasis": neutralEmphasis,
    "--bgColor-accent-emphasis": p.link,
    "--bgColor-accent-muted": muted(p.link),
    "--bgColor-success-emphasis": p.green,
    "--bgColor-success-muted": muted(p.green),
    "--bgColor-danger-emphasis": p.red,
    "--bgColor-danger-muted": muted(p.red),
    "--bgColor-done-emphasis": p.purple,
    "--bgColor-done-muted": muted(p.purple),
    "--bgColor-attention-emphasis": p.yellow,
    "--bgColor-attention-muted": muted(p.yellow),
    "--bgColor-severe-emphasis": mix(p.yellow, p.red, 0.5),
    "--bgColor-severe-muted": muted(mix(p.yellow, p.red, 0.5)),
    "--bgColor-sponsors-emphasis": p.purple,
    "--bgColor-sponsors-muted": muted(p.purple),

    "--fgColor-disabled": p.disabledText,
    "--fgColor-neutral": mutedText,
    "--fgColor-onEmphasis": p.onStatus,
    "--fgColor-onInverse": p.page,
    "--fgColor-accent": p.link,
    "--fgColor-success": statusText(p.green),
    "--fgColor-danger": statusText(p.red),
    "--fgColor-done": statusText(p.purple),
    "--fgColor-attention": statusText(p.yellow),
    "--fgColor-severe": statusText(mix(p.yellow, p.red, 0.5)),
    "--fgColor-sponsors": statusText(p.purple),

    "--borderColor-emphasis": mix(p.border, p.text, 0.4),
    "--borderColor-disabled": withAlpha(p.text, 0.1),
    "--borderColor-translucent": withAlpha(p.text, 0.15),
    "--borderColor-neutral-emphasis": neutralEmphasis,
    // GitHub draws its focus outline in this color.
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
    "--borderColor-severe-emphasis": mix(p.yellow, p.red, 0.5),
    "--borderColor-severe-muted": mutedBorder(mix(p.yellow, p.red, 0.5)),
    "--borderColor-sponsors-emphasis": p.purple,
    "--borderColor-sponsors-muted": mutedBorder(p.purple),

    "--overlay-bgColor": p.overlay,
    "--overlay-backdrop-bgColor": withAlpha(mix(p.page, "#000000", 0.5), 0.5),
    "--selection-bgColor": p.selection,
    "--highlight-neutral-bgColor": muted(p.yellow),
    "--skeletonLoader-bgColor": withAlpha(p.text, 0.1),
    "--sideNav-bgColor-selected": mix(p.page, p.text, 0.08),
    "--underlineNav-borderColor-active": p.activeTab,
    "--treeViewItem-leadingVisual-iconColor-rest": p.link,
    "--avatarStack-fade-bgColor-default": mix(p.page, p.text, 0.2),
    "--avatarStack-fade-bgColor-muted": mix(p.side, p.text, 0.15),

    "--header-bgColor": p.header,
    "--header-fgColor-default": p.headerText,
    "--header-fgColor-logo": p.headerText,
    "--header-borderColor-divider": mix(p.header, p.headerText, 0.3),
    "--headerSearch-bgColor": p.header,
    "--headerSearch-borderColor": mix(p.header, p.headerText, 0.3),

    "--control-bgColor-rest": p.control,
    "--control-bgColor-hover": mix(p.control, p.controlText, 0.08),
    "--control-bgColor-active": mix(p.control, p.controlText, 0.14),
    "--control-fgColor-rest": p.controlText,
    "--control-checked-bgColor-hover": mix(p.link, p.onStatus, 0.1),
    "--control-checked-bgColor-active": mix(p.link, p.onStatus, 0.2),
    "--control-danger-bgColor-active": withAlpha(p.red, 0.25),
    "--controlTrack-bgColor-rest": mix(p.page, p.text, 0.12),
    "--controlTrack-bgColor-hover": mix(p.page, p.text, 0.16),
    "--controlTrack-bgColor-active": mix(p.page, p.text, 0.2),
    "--controlTrack-fgColor-rest": p.mutedText,
    "--controlKnob-bgColor-rest": p.page,
    "--controlKnob-bgColor-checked": p.page,
    "--selectMenu-bgColor-active": muted(p.link),

    ...primaryButtonVariables(p),
    ...otherButtonVariables(p),
    ...variablesFixedBySomeThemes(p),

    "--diffBlob-additionLine-bgColor": p.addedLine,
    "--diffBlob-additionNum-bgColor": mix(p.addedLine, p.green, 0.15),
    "--diffBlob-additionWord-bgColor": p.addedWord,
    "--diffBlob-deletionLine-bgColor": p.removedLine,
    "--diffBlob-deletionNum-bgColor": mix(p.removedLine, p.red, 0.15),
    "--diffBlob-deletionWord-bgColor": p.removedWord,
    "--diffBlob-hunkNum-bgColor-rest": mix(p.page, p.link, 0.25),
  };
}

export function headerVariables(p: Palette): Variables {
  return areaWithControls(p.header, p.headerText);
}

export function sideBarVariables(p: Palette): Variables {
  return areaWithControls(p.side, p.sideText);
}

/**
 * An area with its own background inside the page. Variables that refer to others were already
 * worked out for the page, so the ones used in such areas have to be set again.
 */
function areaWithControls(background: string, text: string): Variables {
  const border = mix(background, text, 0.2);
  const control = mix(background, text, 0.08);
  return {
    ...areaVariables({ background, text, mutedText: mix(text, background, 0.2), border }),
    "--bgColor-muted": background,
    "--bgColor-inset": background,
    "--control-bgColor-rest": control,
    "--control-fgColor-rest": text,
    "--control-iconColor-rest": mix(text, background, 0.2),
    "--control-fgColor-placeholder": mix(text, background, 0.2),
    "--control-borderColor-rest": border,
    "--button-default-bgColor-rest": control,
    "--button-default-bgColor-hover": mix(background, text, 0.14),
    "--button-default-bgColor-active": mix(background, text, 0.2),
    "--button-default-fgColor-rest": text,
    "--button-default-borderColor-rest": border,
    "--button-invisible-fgColor-rest": text,
    "--button-invisible-iconColor-rest": mix(text, background, 0.2),
    "--button-invisible-fgColor-hover": text,
    "--button-invisible-iconColor-hover": mix(text, background, 0.2),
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

function otherButtonVariables(p: Palette): Variables {
  const onRed = readableOn(p.red);
  const onLink = readableOn(p.link);
  return {
    "--button-default-shadow-resting": "none",
    "--button-inactive-bgColor": mix(p.page, p.text, 0.12),
    "--button-inactive-fgColor": p.mutedText,
    "--button-star-iconColor": p.yellow,
    // The theme's red is meant for its page, and can be hard to read on its button color.
    "--button-danger-bgColor-rest": p.page,
    "--button-danger-fgColor-rest": p.red,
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
    "--buttonCounter-danger-fgColor-rest": p.red,
    "--buttonCounter-danger-fgColor-hover": onRed,
    "--buttonCounter-danger-fgColor-disabled": withAlpha(p.red, 0.5),
    "--button-outline-fgColor-hover": onLink,
    "--button-outline-fgColor-active": onLink,
    "--button-outline-fgColor-disabled": withAlpha(p.link, 0.5),
    "--button-outline-bgColor-active": mix(p.link, onLink === "#000000" ? "#ffffff" : "#000000", 0.15),
    "--button-outline-shadow-selected": "none",
    "--buttonCounter-outline-bgColor-rest": withAlpha(p.link, 0.1),
    "--buttonCounter-outline-bgColor-hover": withAlpha(onLink, 0.2),
    "--buttonCounter-outline-bgColor-disabled": withAlpha(p.link, 0.05),
    "--buttonKeybindingHint-default-bgColor-rest": mix(p.control, p.controlText, 0.08),
    "--buttonKeybindingHint-inactive-bgColor": mix(p.page, p.text, 0.08),
    "--reactionButton-selected-bgColor-rest": mix(p.page, p.link, 0.15),
    "--reactionButton-selected-bgColor-hover": mix(p.page, p.link, 0.25),
    "--reactionButton-selected-fgColor-hover": p.link,
  };
}

/** GitHub's light theme makes these refer to other variables, but its dark or high-contrast ones do not. */
function variablesFixedBySomeThemes(p: Palette): Variables {
  const onRed = readableOn(p.red);
  return {
    "--focus-outline-color": p.focus,
    "--borderColor-neutral-muted": withAlpha(p.border, 0.7),
    "--overlay-borderColor": withAlpha(p.border, 0.7),
    "--timelineBadge-bgColor": p.side,
    "--menu-bgColor-active": withAlpha(p.text, 0.08),
    "--progressBar-bgColor-neutral": p.mutedText,
    "--progressBar-track-borderColor": withAlpha(p.border, 0),
    "--codeMirror-selection-bgColor": p.selection,
    "--diffBlob-hunkLine-bgColor": mix(p.page, p.link, 0.15),

    "--control-borderColor-disabled": withAlpha(p.text, 0.1),
    "--control-borderColor-selected": p.control,
    "--control-danger-fgColor-hover": p.red,
    "--control-checked-fgColor-disabled": p.onStatus,
    "--control-checked-borderColor-rest": p.link,
    "--control-checked-borderColor-hover": mix(p.link, p.onStatus, 0.1),
    "--control-checked-borderColor-active": mix(p.link, p.onStatus, 0.2),
    "--controlTrack-borderColor-rest": p.border,

    "--button-primary-borderColor-rest": withAlpha(p.text, 0.15),
    "--button-primary-borderColor-disabled": mix(p.page, p.green, 0.4),
    "--button-danger-borderColor-hover": withAlpha(p.text, 0.15),
    "--button-danger-borderColor-active": withAlpha(p.text, 0.15),
    "--button-outline-fgColor-rest": p.link,
    "--button-outline-bgColor-rest": p.control,
    "--button-outline-borderColor-hover": withAlpha(p.text, 0.15),
    "--button-invisible-bgColor-hover": withAlpha(p.text, 0.08),
    "--button-invisible-bgColor-active": withAlpha(p.text, 0.14),
    "--button-invisible-iconColor-hover": p.mutedText,
    "--button-invisible-fgColor-hover": p.controlText,
    "--buttonCounter-default-bgColor-rest": withAlpha(p.controlText, 0.12),
    "--buttonCounter-outline-fgColor-rest": p.link,
    "--buttonCounter-outline-fgColor-hover": readableOn(p.link),
    "--buttonCounter-outline-fgColor-disabled": withAlpha(p.link, 0.5),
    "--buttonKeybindingHint-primary-borderColor-rest": withAlpha(readableOn(p.green), 0.1),
    "--buttonKeybindingHint-danger-bgColor-hover": withAlpha(onRed, 0.2),
    "--buttonKeybindingHint-danger-bgColor-active": withAlpha(onRed, 0.4),
    "--buttonKeybindingHint-danger-borderColor-hover": withAlpha(onRed, 0.1),
  };
}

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
    "--prettylights-syntax-carriageReturn-bg": p.red,
    "--prettylights-syntax-markup-inserted-bg": p.addedLine,
    "--prettylights-syntax-markup-deleted-bg": p.removedLine,
    "--prettylights-syntax-markup-changed-bg": mix(p.page, p.yellow, 0.15),
    "--prettylights-syntax-markup-ignored-text": p.mutedText,
    "--prettylights-syntax-markup-ignored-bg": p.side,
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
