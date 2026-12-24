import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(
  readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"),
) as {
  manifest_version: number;
  permissions: string[];
  host_permissions: string[];
  options_ui: { page: string };
  content_scripts: { matches: string[]; js: string[] }[];
};

describe("extension manifest", () => {
  it("uses only the GitHub host and exposes an options page", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(["storage"]);
    expect(manifest.host_permissions).toEqual(["https://github.com/*"]);
    expect(manifest.options_ui.page).toBe("options.html");
    expect(manifest.content_scripts).toHaveLength(1);
    expect(manifest.content_scripts[0].matches).toEqual(["https://github.com/*"]);
  });
});
