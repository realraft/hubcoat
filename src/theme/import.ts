import {
  guessThemeType,
  isObject,
  nonEmptyString,
  parseJson,
  parseThemeFile,
  toThemeType,
  type ThemeFile,
} from "./parse";
import { ImportError, type ImportedTheme, type ImportResult, type ThemeType } from "./types";
import { ZipReader } from "./zip";

const MB = 1024 * 1024;
export const MAX_FILE_BYTES = 50 * MB;
export const MAX_THEME_BYTES = 5 * MB;
export const MAX_THEMES = 100;
const MAX_INCLUDES = 10;

const PACKAGE_ROOT = "extension";

export async function importFile(file: File): Promise<ImportResult> {
  const extension = /\.(vsix|json)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (!extension) {
    throw new ImportError("This file type is not supported. Choose a .vsix or .json file.");
  }
  const limit = extension === "vsix" ? MAX_FILE_BYTES : MAX_THEME_BYTES;
  if (file.size > limit) {
    throw new ImportError(`This file is too large. The limit for .${extension} files is ${limit / MB} MB.`);
  }
  return extension === "vsix"
    ? importPackage(new Uint8Array(await file.arrayBuffer()))
    : importThemeJson(await file.text(), file.name);
}

function importThemeJson(text: string, fileName: string): ImportResult {
  const theme = parseThemeFile(text);
  if (theme.include) theme.notes.push(includeNote(theme.include));
  const imported = toImportedTheme(theme, {
    id: `file:${fileName}`,
    name: theme.name ?? fileName.replace(/\.json$/i, ""),
  });
  return { imported: [imported], failed: [] };
}

async function importPackage(bytes: Uint8Array<ArrayBuffer>): Promise<ImportResult> {
  const zip = new ZipReader(bytes);
  const manifest = parseJson(await zip.readText(`${PACKAGE_ROOT}/package.json`, MAX_THEME_BYTES));
  const contributes = isObject(manifest) ? manifest.contributes : undefined;
  const declared = isObject(contributes) ? contributes.themes : undefined;
  if (!isObject(manifest) || !Array.isArray(declared) || declared.length === 0) {
    throw new ImportError("This package contains no color themes.");
  }
  if (declared.length > MAX_THEMES) {
    throw new ImportError(`This package declares more than ${MAX_THEMES} themes, which is the limit.`);
  }

  const packageId = `${String(manifest.publisher)}.${String(manifest.name)}`;
  const translate = await readTranslations(zip);
  const result: ImportResult = { imported: [], failed: [] };
  const usedIds = new Set<string>();

  for (const [index, entry] of declared.entries()) {
    const label = isObject(entry) ? translate(entry.label) : undefined;
    try {
      const path = isObject(entry) ? nonEmptyString(entry.path) : undefined;
      if (!isObject(entry) || !path) throw new ImportError("The package does not say where this theme is.");
      const fullPath = resolvePath(PACKAGE_ROOT, path);
      if (!fullPath) throw new ImportError("Its file path points outside the package.");

      const theme = await readPackagedTheme(zip, fullPath);
      let id = `${packageId}:${fullPath}`;
      while (usedIds.has(id)) id += "+";
      usedIds.add(id);
      result.imported.push(
        toImportedTheme(theme, {
          id,
          name: label ?? theme.name ?? baseName(fullPath),
          type: toThemeType(entry.uiTheme),
        }),
      );
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
      result.failed.push({ name: label ?? `Theme ${index + 1}`, reason: error.message });
    }
  }
  return result;
}

/** Reads a theme and the files it includes. Values in the including file take priority. */
async function readPackagedTheme(zip: ZipReader, path: string): Promise<ThemeFile> {
  const theme = parseThemeFile(await zip.readText(path, MAX_THEME_BYTES));
  const seen = new Set([path.toLowerCase()]);
  let current = theme;
  let currentPath = path;

  while (current.include) {
    const include = current.include;
    const nextPath = resolvePath(directory(currentPath), include);
    if (!nextPath || seen.has(nextPath.toLowerCase()) || seen.size > MAX_INCLUDES || !zip.has(nextPath)) {
      theme.notes.push(includeNote(include));
      break;
    }
    seen.add(nextPath.toLowerCase());
    try {
      current = parseThemeFile(await zip.readText(nextPath, MAX_THEME_BYTES));
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
      theme.notes.push(includeNote(include));
      break;
    }
    currentPath = nextPath;
    theme.colors = { ...current.colors, ...theme.colors };
    theme.tokenRules = [...current.tokenRules, ...theme.tokenRules];
    theme.type ??= current.type;
    theme.skipped += current.skipped;
    theme.notes.push(...current.notes);
  }
  return theme;
}

function toImportedTheme(
  file: ThemeFile,
  { id, name, type }: { id: string; name: string; type?: ThemeType },
): ImportedTheme {
  const { colors, tokenRules, skipped, notes } = file;
  if (Object.keys(colors).length === 0 && tokenRules.length === 0) {
    throw new ImportError("This file is not a color theme, or it has no usable colors.");
  }
  return {
    theme: { id, name, type: type ?? file.type ?? guessThemeType(colors), colors, tokenRules },
    skipped,
    notes,
  };
}

/** Resolves names written as %key% using the package's default language file. */
async function readTranslations(zip: ZipReader): Promise<(label: unknown) => string | undefined> {
  const path = `${PACKAGE_ROOT}/package.nls.json`;
  let messages: Record<string, unknown> = {};
  if (zip.has(path)) {
    try {
      const json = parseJson(await zip.readText(path, MAX_THEME_BYTES));
      if (isObject(json)) messages = json;
    } catch (error) {
      // A broken language file only affects names, and those have fallbacks.
      if (!(error instanceof ImportError)) throw error;
    }
  }
  return (label) => {
    const text = nonEmptyString(label);
    const key = text && /^%(.+)%$/.exec(text)?.[1];
    if (!key) return text;
    const message = messages[key];
    return nonEmptyString(isObject(message) ? message.message : message);
  };
}

/** Returns undefined for paths that leave the package's extension folder. */
function resolvePath(from: string, path: string): string | undefined {
  const parts = from.split("/");
  for (const part of path.replaceAll("\\", "/").split("/")) {
    if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
    if (parts.length === 0) return undefined;
  }
  return parts[0] === PACKAGE_ROOT ? parts.join("/") : undefined;
}

function directory(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1).replace(/\.json$/i, "");
}

function includeNote(include: string): string {
  return `It includes ${include}, which could not be used.`;
}
