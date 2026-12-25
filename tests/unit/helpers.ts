import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import type { IconPack } from "../../src/file-icons/pack";
import { importFile } from "../../src/theme/import";
import type { Theme } from "../../src/theme/types";

export function fixture(name: "catppuccin" | "dracula" | "catppuccin-icons" | "material-icons"): File {
  const url = new URL(`../fixtures/${name}.vsix`, import.meta.url);
  return new File([readFileSync(url)], `${name}.vsix`);
}

export async function fixtureTheme(name: "catppuccin" | "dracula", label: string): Promise<Theme> {
  const { imported } = await importFile(fixture(name));
  return imported.find(({ theme }) => theme.name === label)!.theme;
}

export function makeTheme(colors: Record<string, string>, type: Theme["type"] = "light"): Theme {
  return { id: "a", name: "a", type, colors, tokenRules: [] };
}

export function jsonFile(content: unknown, name = "theme.json"): File {
  return new File([typeof content === "string" ? content : JSON.stringify(content)], name);
}

/** Builds a package from paths relative to its "extension" folder. Everything but text and bytes is written as JSON. */
export function vsix(files: Record<string, unknown>): Uint8Array<ArrayBuffer> {
  const entries = Object.entries(files).map(([path, content]) => [
    `extension/${path}`,
    content instanceof Uint8Array ? content : strToU8(typeof content === "string" ? content : JSON.stringify(content)),
  ]);
  return zipSync(Object.fromEntries(entries)) as Uint8Array<ArrayBuffer>;
}

export async function fixturePack(name: "catppuccin-icons" | "material-icons", label: string): Promise<IconPack> {
  const { iconPacks } = await importFile(fixture(name));
  return iconPacks.find((each) => each.name === label)!.pack;
}

export function vsixFile(themes: unknown, files: Record<string, unknown> = {}, iconThemes?: unknown): File {
  const manifest = { publisher: "test", name: "pack", contributes: { themes, iconThemes } };
  return new File([vsix({ "package.json": manifest, ...files })], "pack.vsix");
}

export const svg = (content = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${content}</svg>`;

/** A package with one icon pack, whose definitions are the paths of pictures. */
export function iconFile(icons: Record<string, unknown>, files: Record<string, unknown>): File {
  return vsixFile(undefined, { "icons/list.json": icons, ...files }, [{ id: "a", label: "Mine", path: "./icons/list.json" }]);
}
