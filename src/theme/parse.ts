import { parse, type ParseError } from "jsonc-parser";
import { luminance, parseHex } from "./color";
import { ImportError, type ThemeType, type TokenRule } from "./types";

/** The contents of one theme file, before the files it includes are added. */
export interface ThemeFile {
  name?: string;
  type?: ThemeType;
  include?: string;
  colors: Record<string, string>;
  tokenRules: TokenRule[];
  /** It says which files have which icons, and has no colors. */
  isIconTheme: boolean;
  skipped: number;
  notes: string[];
}

const FONT_STYLES = new Set(["italic", "bold", "underline", "strikethrough"]);
/** Themes use these to say that a scope has no style. */
const NO_FONT_STYLE = new Set(["normal", "regular", "none"]);

export function parseJson(text: string): unknown {
  const errors: ParseError[] = [];
  const value: unknown = parse(text.replace(/^\uFEFF/, ""), errors, { allowTrailingComma: true });
  if (errors.length > 0) throw new ImportError("The file is not valid JSON.");
  return value;
}

export function parseThemeFile(text: string): ThemeFile {
  const json = parseJson(text);
  if (!isObject(json)) throw new ImportError("The file is not a color theme.");

  const file: ThemeFile = {
    colors: {}, tokenRules: [], isIconTheme: isObject(json.iconDefinitions), skipped: 0, notes: [],
  };
  file.name = nonEmptyString(json.name);
  file.type = toThemeType(json.type);
  file.include = nonEmptyString(json.include);

  if (isObject(json.colors)) {
    for (const [id, value] of Object.entries(json.colors)) {
      const color = parseHex(value);
      if (color) file.colors[id] = color;
      else file.skipped += 1;
    }
  }

  if (Array.isArray(json.tokenColors)) {
    for (const entry of json.tokenColors) addTokenRule(file, entry);
  } else if (typeof json.tokenColors === "string") {
    file.notes.push("Its syntax colors are in a separate .tmTheme file, which is not supported.");
  }
  return file;
}

function addTokenRule(file: ThemeFile, entry: unknown): void {
  if (!isObject(entry) || !isObject(entry.settings)) {
    file.skipped += 1;
    return;
  }

  const rule: TokenRule = { scopes: [] };
  if (entry.scope !== undefined) {
    rule.scopes = (Array.isArray(entry.scope) ? entry.scope : [entry.scope])
      .filter((scope) => typeof scope === "string")
      .flatMap((scope) => scope.split(","))
      .map((scope) => scope.trim())
      .filter(Boolean);
    // Without this, a rule with a broken scope would apply to all code.
    if (rule.scopes.length === 0) {
      file.skipped += 1;
      return;
    }
  }

  const { foreground, fontStyle } = entry.settings;
  if (foreground !== undefined) {
    rule.foreground = parseHex(foreground);
    if (!rule.foreground) file.skipped += 1;
  }
  if (typeof fontStyle === "string") {
    const styles = fontStyle.split(/\s+/).filter(Boolean);
    const known = styles.filter((style) => FONT_STYLES.has(style));
    file.skipped += styles.filter((style) => !FONT_STYLES.has(style) && !NO_FONT_STYLE.has(style)).length;
    rule.fontStyle = known.join(" ");
  } else if (fontStyle !== undefined) {
    file.skipped += 1;
  }

  if (rule.foreground !== undefined || rule.fontStyle !== undefined) file.tokenRules.push(rule);
}

/** Accepts both the "type" in theme files and the "uiTheme" in package manifests. */
export function toThemeType(value: unknown): ThemeType | undefined {
  switch (value) {
    case "light":
    case "vs":
    case "hcLight":
    case "hc-light":
      return "light";
    case "dark":
    case "vs-dark":
    case "hc":
    case "hcDark":
    case "hc-black":
      return "dark";
    default:
      return undefined;
  }
}

/** Works out the type from the colors when a theme does not state one. */
export function guessThemeType(colors: Record<string, string>): ThemeType {
  // 0.18 is the luminance at which black and white text are equally readable.
  const background = colors["editor.background"];
  if (background) return luminance(background) > 0.18 ? "light" : "dark";
  const foreground = colors["editor.foreground"];
  if (foreground) return luminance(foreground) > 0.18 ? "dark" : "light";
  return "dark";
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
