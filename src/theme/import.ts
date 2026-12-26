import { readIconPack } from "../file-icons/pack";
import { directory, PACKAGE_ROOT, resolvePath } from "./package-path";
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
/** Color themes and icon packs, each. */
export const MAX_THEMES = 100;
const MAX_INCLUDES = 10;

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
  if (theme.isIconTheme) {
    throw new ImportError("This file is a list of file icons without their pictures. Import the .vsix package that it is from.");
  }
  if (theme.include) {
    theme.notes.push(`${includeNote(theme.include)} To get them all in one file, use the theme in VS Code and run its command “Generate Color Theme From Current Settings”.`);
  }
  const imported = toImportedTheme(theme, {
    // Many files are called theme.json. Browsers add a number to the name when a file is downloaded again.
    id: theme.name ? `file:${fileName.replace(/ ?\(\d+\)(?=\.json$)/i, "")}:${theme.name}` : `file:${fileName}`,
    name: theme.name ?? fileName.replace(/\.json$/i, ""),
  });
  return { imported: [imported], iconPacks: [], failed: [] };
}

async function importPackage(bytes: Uint8Array<ArrayBuffer>): Promise<ImportResult> {
  const zip = new ZipReader(bytes);
  const manifest = parseJson(await zip.readText(`${PACKAGE_ROOT}/package.json`, MAX_THEME_BYTES));
  const contributes = isObject(manifest) ? manifest.contributes : undefined;
  const declared = (key: string) => {
    const entries = isObject(contributes) ? contributes[key] : undefined;
    return Array.isArray(entries) ? entries : [];
  };
  const themes = declared("themes");
  const iconThemes = declared("iconThemes");
  if (!isObject(manifest) || themes.length + iconThemes.length === 0) {
    throw new ImportError("This package contains no color themes or file icons.");
  }
  if (Math.max(themes.length, iconThemes.length) > MAX_THEMES) {
    throw new ImportError(`This package declares more than ${MAX_THEMES} themes, which is the limit.`);
  }

  const packageId = `${String(manifest.publisher)}.${String(manifest.name)}`;
  const translate = await readTranslations(zip);
  const result: ImportResult = { imported: [], iconPacks: [], failed: [] };
  const usedIds = new Set<string>();
  const uniqueId = (path: string) => {
    let id = `${packageId}:${path}`;
    while (usedIds.has(id)) id += "+";
    usedIds.add(id);
    return id;
  };
  /** Reads what the package declares, one after the other, and goes on after one that cannot be used. */
  const readAll = async (
    entries: unknown[],
    kind: string,
    read: (path: string, label: string | undefined, entry: Record<string, unknown>) => Promise<void>,
  ) => {
    for (const [index, entry] of entries.entries()) {
      const label = isObject(entry) ? translate(entry.label) : undefined;
      try {
        const path = isObject(entry) ? nonEmptyString(entry.path) : undefined;
        if (!isObject(entry) || !path) throw new ImportError("The package does not say where it is.");
        const fullPath = resolvePath(PACKAGE_ROOT, path);
        if (!fullPath) throw new ImportError("Its file path points outside the package.");
        await read(fullPath, label, entry);
      } catch (error) {
        if (!(error instanceof ImportError)) throw error;
        result.failed.push({ name: label ?? `${kind} ${index + 1}`, reason: error.message });
      }
    }
  };

  await readAll(themes, "Theme", async (path, label, entry) => {
    if (/\.tmTheme$/i.test(path)) throw new ImportError("It is in the old .tmTheme format, which is not supported.");
    const theme = await readPackagedTheme(zip, path);
    result.imported.push(
      toImportedTheme(theme, {
        id: uniqueId(path),
        name: label ?? theme.name ?? baseName(path),
        type: toThemeType(entry.uiTheme),
      }),
    );
  });
  await readAll(iconThemes, "Icon pack", async (path, label) => {
    const { pack, leftOut } = await readIconPack(zip, path);
    result.iconPacks.push({ id: uniqueId(path), name: label ?? baseName(path), pack, leftOut });
  });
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

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1).replace(/\.json$/i, "");
}

function includeNote(include: string): string {
  return `Some colors are missing, because they are in another file (${include}).`;
}
