import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { importFile } from "../../src/theme/import";
import type { Theme } from "../../src/theme/types";

export function fixture(name: "catppuccin" | "dracula"): File {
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

/** Builds a package from paths relative to its "extension" folder. */
export function vsix(files: Record<string, unknown>): Uint8Array<ArrayBuffer> {
  const entries = Object.entries(files).map(([path, content]) => [
    `extension/${path}`,
    strToU8(typeof content === "string" ? content : JSON.stringify(content)),
  ]);
  return zipSync(Object.fromEntries(entries)) as Uint8Array<ArrayBuffer>;
}

export function vsixFile(themes: unknown, files: Record<string, unknown> = {}): File {
  const manifest = { publisher: "test", name: "pack", contributes: { themes } };
  return new File([vsix({ "package.json": manifest, ...files })], "pack.vsix");
}
