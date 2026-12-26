import { LANGUAGE_OF } from "./languages";
import type { IconNames, IconPack } from "./pack";

export interface ListedItem {
  /** At least the name. The folder that it is in only matters for some icons. */
  path: string;
  folder: boolean;
  open?: boolean;
}

/** The position of the picture for a file or folder, chosen like VS Code does. Undefined if the pack has none. */
export function pictureFor({ names, light }: IconPack, { path, folder, open }: ListedItem, onLightPage: boolean): number | undefined {
  const sections = onLightPage && light ? [light, names] : [names];
  const parts = path.toLowerCase().split("/");
  const name = parts.at(-1)!;
  const parent = parts.at(-2);

  const named = (list: keyof IconNames & `${string}s`, key: string) => {
    for (const section of sections) if (Object.hasOwn(section[list], key)) return section[list][key];
  };
  const inParent = (list: "fileNames" | "fileExtensions" | "folderNames" | "openFolderNames", key: string) =>
    (parent === undefined ? undefined : named(list, `${parent}/${key}`)) ?? named(list, key);
  const usual = (key: "file" | "folder" | "openFolder") => sections.find((section) => section[key] !== undefined)?.[key];

  if (folder) {
    return (open ? inParent("openFolderNames", name) : undefined) ?? inParent("folderNames", name)
      ?? (open ? usual("openFolder") : undefined) ?? usual("folder");
  }

  let position = inParent("fileNames", name);
  const extensions = extensionsOf(name);
  for (const extension of extensions) position ??= inParent("fileExtensions", extension);
  for (const key of [name, ...extensions.map((extension) => `.${extension}`)]) {
    const language = position === undefined ? LANGUAGE_OF.get(key) : undefined;
    if (language) position = named("languages", language);
  }
  return position ?? usual("file");
}

/** "a.d.ts" has the extensions "d.ts" and "ts". */
function extensionsOf(name: string): string[] {
  const parts = name.split(".");
  return parts.slice(1).map((_, index) => parts.slice(index + 1).join("."));
}
