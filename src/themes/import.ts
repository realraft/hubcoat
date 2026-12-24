import JSZip from "jszip";
import { parse, printParseErrorCode, type ParseError } from "jsonc-parser";
import type { ThemeRecord, ThemeTokenRule, TokenSettings } from "./types";

const MAX_VSIX_BYTES = 64 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
const MAX_THEME_BYTES = 8 * 1024 * 1024;
const MAX_THEME_CONTRIBUTIONS = 100;
const COLOR_PATTERN = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const FONT_STYLES = new Set(["bold", "italic", "underline", "strikethrough"]);

export class ThemeImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ThemeImportError";
  }
}

export interface VsixImportResult {
  themes: ThemeRecord[];
  errors: string[];
}

export function importThemeJson(text: string): ThemeRecord {
  return normalizeTheme(parseThemeDocument(text, "Theme file"));
}

export async function importVsix(
  input: ArrayBuffer | Uint8Array,
): Promise<VsixImportResult> {
  if (input.byteLength === 0 || input.byteLength > MAX_VSIX_BYTES) {
    throw new ThemeImportError("The VSIX file is empty or exceeds the 64 MB size limit.");
  }

  let archive: JSZip;
  try {
    archive = await JSZip.loadAsync(input);
  } catch (error) {
    throw new ThemeImportError(`Unable to read VSIX archive: ${errorMessage(error)}`);
  }

  for (const [path, entry] of Object.entries(archive.files)) {
    const originalPath = entry.unsafeOriginalName ?? path;
    if (hasUnsafePath(originalPath)) {
      throw new ThemeImportError(`The VSIX archive contains an unsafe path: ${originalPath}`);
    }
  }

  const packageEntry = archive.file("extension/package.json");
  if (!packageEntry || packageEntry.dir) {
    throw new ThemeImportError("The VSIX package is missing extension/package.json.");
  }

  const packageText = await readArchiveText(
    packageEntry,
    "extension/package.json",
    MAX_MANIFEST_BYTES,
  );
  const packageManifest = parseThemeDocument(packageText, "VSIX package manifest");
  const contributions = isRecord(packageManifest) &&
    isRecord(packageManifest.contributes)
    ? packageManifest.contributes.themes
    : undefined;

  if (!Array.isArray(contributions) || contributions.length === 0) {
    throw new ThemeImportError("The VSIX package does not declare any color themes.");
  }
  if (contributions.length > MAX_THEME_CONTRIBUTIONS) {
    throw new ThemeImportError(
      `The VSIX package declares more than ${MAX_THEME_CONTRIBUTIONS} color themes.`,
    );
  }

  const themes: ThemeRecord[] = [];
  const errors: string[] = [];

  for (const [index, contribution] of contributions.entries()) {
    try {
      if (!isRecord(contribution) || typeof contribution.path !== "string") {
        throw new ThemeImportError("The theme contribution has no valid path.");
      }

      const archivePath = resolveThemePath(contribution.path);
      const themeEntry = archive.file(archivePath);
      if (!themeEntry || themeEntry.dir) {
        throw new ThemeImportError(`Theme file "${archivePath}" was not found.`);
      }

      const themeText = await readArchiveText(themeEntry, archivePath, MAX_THEME_BYTES);
      const fallbackName = nonEmptyString(contribution.label);
      themes.push(normalizeTheme(parseThemeDocument(themeText, archivePath), fallbackName));
    } catch (error) {
      errors.push(`Theme contribution ${index + 1}: ${errorMessage(error)}`);
    }
  }

  if (themes.length === 0) {
    const detail = errors.length > 0 ? ` ${errors.join(" ")}` : "";
    throw new ThemeImportError(`The VSIX package contains no usable color themes.${detail}`);
  }

  return { themes, errors };
}

function parseThemeDocument(text: string, label: string): unknown {
  const errors: ParseError[] = [];
  const value: unknown = parse(text, errors, { allowTrailingComma: true });

  if (errors.length > 0) {
    const first = errors[0];
    throw new ThemeImportError(
      `${label} contains invalid JSON: ${printParseErrorCode(first.error)} at offset ${first.offset}.`,
    );
  }

  if (!isRecord(value)) {
    throw new ThemeImportError(`${label} must contain a JSON object.`);
  }

  return value;
}

function normalizeTheme(value: unknown, fallbackName?: string): ThemeRecord {
  if (!isRecord(value)) {
    throw new ThemeImportError("A color theme must be a JSON object.");
  }

  const name = nonEmptyString(value.name) ?? fallbackName;
  if (!name) {
    throw new ThemeImportError("The color theme has no display name.");
  }

  const colors: Record<string, string> = {};
  if (value.colors !== undefined) {
    if (!isRecord(value.colors)) {
      throw new ThemeImportError(`Theme "${name}" has an invalid colors map.`);
    }

    for (const [colorId, colorValue] of Object.entries(value.colors)) {
      if (!/^[\da-z][\w.-]*$/i.test(colorId) || !isColor(colorValue)) {
        throw new ThemeImportError(`Theme "${name}" has an invalid color entry "${colorId}".`);
      }
      colors[colorId] = colorValue;
    }
  }

  const tokenRules: ThemeTokenRule[] = [];
  if (value.tokenColors !== undefined) {
    if (!Array.isArray(value.tokenColors)) {
      throw new ThemeImportError(`Theme "${name}" has invalid token rules; an array is required.`);
    }

    tokenRules.push(...value.tokenColors.map((rule, index) => normalizeTokenRule(rule, name, index)));
  }

  if (Object.keys(colors).length === 0 && tokenRules.length === 0) {
    throw new ThemeImportError(`Theme "${name}" does not define any usable colors or token rules.`);
  }

  return {
    id: globalThis.crypto.randomUUID(),
    name,
    colors,
    tokenRules,
  };
}

function normalizeTokenRule(value: unknown, themeName: string, index: number): ThemeTokenRule {
  const label = `Theme "${themeName}" token rule ${index + 1}`;
  if (!isRecord(value) || !isRecord(value.settings)) {
    throw new ThemeImportError(`${label} must contain a settings object.`);
  }

  let scope: string | string[] | undefined;
  if (value.scope !== undefined) {
    if (typeof value.scope === "string" && value.scope.trim()) {
      scope = value.scope;
    } else if (
      Array.isArray(value.scope) &&
      value.scope.length > 0 &&
      value.scope.every((item) => typeof item === "string" && item.trim())
    ) {
      scope = value.scope;
    } else {
      throw new ThemeImportError(`${label} has an invalid scope.`);
    }
  }

  const settings: TokenSettings = {};
  for (const key of ["foreground", "background"] as const) {
    const color = value.settings[key];
    if (color !== undefined) {
      if (!isColor(color)) {
        throw new ThemeImportError(`${label} has an invalid ${key} color.`);
      }
      settings[key] = color;
    }
  }

  const fontStyle = value.settings.fontStyle;
  if (fontStyle !== undefined) {
    if (
      typeof fontStyle !== "string" ||
      (fontStyle.trim() !== "" &&
        !fontStyle.trim().split(/\s+/).every((style) => FONT_STYLES.has(style)))
    ) {
      throw new ThemeImportError(`${label} has an invalid fontStyle.`);
    }
    settings.fontStyle = fontStyle;
  }

  if (Object.keys(settings).length === 0) {
    throw new ThemeImportError(`${label} has no supported settings.`);
  }

  return scope === undefined ? { settings } : { scope, settings };
}

async function readArchiveText(
  entry: JSZip.JSZipObject,
  path: string,
  maxBytes: number,
): Promise<string> {
  let content: Uint8Array;
  try {
    content = await entry.async("uint8array");
  } catch (error) {
    throw new ThemeImportError(`Unable to read "${path}": ${errorMessage(error)}`);
  }

  if (content.byteLength > maxBytes) {
    throw new ThemeImportError(`File "${path}" exceeds the ${formatBytes(maxBytes)} size limit.`);
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    throw new ThemeImportError(`File "${path}" is not valid UTF-8.`);
  }
}

function resolveThemePath(declaredPath: string): string {
  const relativePath = declaredPath.startsWith("./") ? declaredPath.slice(2) : declaredPath;
  if (!relativePath || relativePath.endsWith("/") || hasUnsafePath(relativePath)) {
    throw new ThemeImportError(`The theme path "${declaredPath}" is unsafe.`);
  }

  return relativePath.startsWith("extension/")
    ? relativePath
    : `extension/${relativePath}`;
}

function hasUnsafePath(path: string): boolean {
  if (
    !path ||
    path.includes("\0") ||
    path.includes("\\") ||
    path.includes(":") ||
    path.startsWith("/")
  ) {
    return true;
  }

  const segments = path.split("/");
  return segments.some(
    (segment, index) =>
      segment === "." ||
      segment === ".." ||
      (segment === "" && index !== segments.length - 1),
  );
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && COLOR_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatBytes(bytes: number): string {
  return `${bytes / (1024 * 1024)} MB`;
}
