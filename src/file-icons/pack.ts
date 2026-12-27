import { directory, resolvePath } from "../theme/package-path";
import { isObject, nonEmptyString, parseJson } from "../theme/parse";
import { ImportError } from "../theme/types";
import type { ZipReader } from "../theme/zip";
import { toBase64 } from "./picture";

const MB = 1024 * 1024;
const MAX_LIST_BYTES = 5 * MB;
export const MAX_PICTURE_BYTES = 1 * MB;
export const MAX_PACK_BYTES = 20 * MB;
/** Few enough that a pack that is too large is noticed early. */
const PICTURES_AT_ONCE = 50;

/** Which picture stands for what, as positions in the pack's pictures. All names are in lowercase. */
export interface IconNames {
  file?: number;
  folder?: number;
  openFolder?: number;
  /** Names and extensions can start with the name of the folder that the file is in, as in "workflows/yml". */
  fileNames: Record<string, number>;
  /** Without the first dot. */
  fileExtensions: Record<string, number>;
  languages: Record<string, number>;
  folderNames: Record<string, number>;
  openFolderNames: Record<string, number>;
}

/** What a VS Code file icon theme is reduced to. */
export interface IconPack {
  /** The text of an SVG file, or a PNG file as a data URL. */
  pictures: string[];
  names: IconNames;
  /** Goes before the other names on light pages. */
  light?: IconNames;
}

/** Reads a file icon theme. Icons that cannot be used are left out and counted. */
export async function readIconPack(zip: ZipReader, path: string): Promise<{ pack: IconPack; leftOut: number }> {
  const json = parseJson(await zip.readText(path, MAX_LIST_BYTES));
  const definitions = isObject(json) ? json.iconDefinitions : undefined;
  if (!isObject(json) || !isObject(definitions)) throw new ImportError("The file is not a file icon theme.");

  const names = readNames(json);
  const light = isObject(json.light) ? readNames(json.light) : undefined;
  const ids = new Set([names, light].flatMap((each) => (each ? usedIds(each) : [])));

  const paths = new Map<string, string>();
  let leftOut = 0;
  let drawnWithFont = false;
  for (const id of ids) {
    const definition = Object.hasOwn(definitions, id) ? definitions[id] : undefined;
    if (!isObject(definition)) continue;
    const picture = nonEmptyString(definition.iconPath);
    const fullPath = picture && resolvePath(directory(path), picture);
    if (fullPath && zip.has(fullPath) && /\.(svg|png)$/i.test(fullPath)) paths.set(id, fullPath);
    // Left empty by the pack to say that the normal icon is also the one for light pages.
    else if (definition.iconPath !== "") leftOut += 1;
    if (definition.fontCharacter !== undefined) drawnWithFont = true;
  }
  if (paths.size === 0 && drawnWithFont) {
    throw new ImportError("It draws its icons with a font, which is not supported. Only packs with pictures can be used.");
  }

  const pictures: string[] = [];
  const positions = await readPictures(zip, new Set(paths.values()), pictures);
  const positionOf = (id: string | undefined): number | undefined => {
    const picture = id === undefined ? undefined : paths.get(id);
    return picture === undefined ? undefined : positions.get(picture);
  };
  for (const id of paths.keys()) if (positionOf(id) === undefined) leftOut += 1;
  if (pictures.length === 0) throw new ImportError("It has no icons that can be used.");

  const pack: IconPack = { pictures, names: withPositions(names, positionOf) };
  if (light && usedIds(light).length > 0) pack.light = withPositions(light, positionOf);
  return { pack, leftOut };
}

type NamedIds = { [Key in keyof IconNames]: NonNullable<IconNames[Key]> extends number ? string | undefined : Map<string, string> };

function readNames(json: Record<string, unknown>): NamedIds {
  return {
    file: nonEmptyString(json.file),
    folder: nonEmptyString(json.folder),
    openFolder: nonEmptyString(json.folderExpanded),
    fileNames: readMap(json.fileNames),
    fileExtensions: readMap(json.fileExtensions),
    languages: readMap(json.languageIds),
    folderNames: readMap(json.folderNames),
    openFolderNames: readMap(json.folderNamesExpanded),
  };
}

function readMap(json: unknown): Map<string, string> {
  const map = new Map<string, string>();
  for (const [name, id] of isObject(json) ? Object.entries(json) : []) {
    if (typeof id === "string") map.set(name.toLowerCase(), id);
  }
  return map;
}

function usedIds(names: NamedIds): string[] {
  return Object.values(names).flatMap((value) => (typeof value === "string" ? [value] : value ? [...value.values()] : []));
}

function withPositions(names: NamedIds, positionOf: (id: string | undefined) => number | undefined): IconNames {
  const all = (map: Map<string, string>) =>
    Object.fromEntries([...map].flatMap(([name, id]) => {
      const position = positionOf(id);
      return position === undefined ? [] : [[name, position]];
    }));
  return {
    file: positionOf(names.file),
    folder: positionOf(names.folder),
    openFolder: positionOf(names.openFolder),
    fileNames: all(names.fileNames),
    fileExtensions: all(names.fileExtensions),
    languages: all(names.languages),
    folderNames: all(names.folderNames),
    openFolderNames: all(names.openFolderNames),
  };
}

/** Adds the pictures to the list, and returns the position of each path. Paths of unusable pictures are missing. */
async function readPictures(zip: ZipReader, paths: Set<string>, pictures: string[]): Promise<Map<string, number>> {
  const positions = new Map<string, number>();
  const waiting = [...paths];
  let length = 0;
  while (waiting.length > 0) {
    const batch = waiting.splice(0, PICTURES_AT_ONCE);
    const read = await Promise.all(batch.map((path) => readPicture(zip, path)));
    for (const [index, picture] of read.entries()) {
      if (picture === undefined) continue;
      length += picture.length;
      if (length > MAX_PACK_BYTES) throw new ImportError(`Its icons are larger than ${MAX_PACK_BYTES / MB} MB in total.`);
      positions.set(batch[index]!, pictures.push(picture) - 1);
    }
  }
  return positions;
}

async function readPicture(zip: ZipReader, path: string): Promise<string | undefined> {
  try {
    if (/\.svg$/i.test(path)) {
      const text = await zip.readText(path, MAX_PICTURE_BYTES);
      return /<svg[\s>]/i.test(text) && isDrawnQuickly(text) ? text : undefined;
    }
    const bytes = await zip.readBytes(path, MAX_PICTURE_BYTES);
    const isPng = [0x89, 0x50, 0x4e, 0x47].every((byte, index) => bytes[index] === byte);
    return isPng ? `data:image/png;base64,${toBase64(bytes)}` : undefined;
  } catch (error) {
    if (error instanceof ImportError) return undefined;
    throw error;
  }
}

/** A tiny picture can repeat its own parts so often that drawing it freezes the browser, in the popup as well. */
function isDrawnQuickly(svg: string): boolean {
  // Markup in an entity and an SVG file in the picture could repeat more than can be seen here.
  if (/<!ENTITY\s+(?:%\s+)?\S+\s+(?:"[^"]*[<&]|'[^']*[<&])/.test(svg) || /data:image\/svg/i.test(svg)) return false;
  const uses = svg.match(/<(?:[^\s<>/:]+:)?use[\s/>]/g)?.length ?? 0;
  // With its repeated parts written out, it may not be too large either. They repeat most when groups of three hold each other.
  return svg.length * 3 ** (uses / 3) <= MAX_PICTURE_BYTES;
}
