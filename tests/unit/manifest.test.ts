import { expect, test } from "vitest";
import manifest from "../../src/manifest.json";

test("requests only local storage, the list of installed fonts, GitHub and Gist", () => {
  expect(manifest.permissions).toEqual(["storage", "fontSettings"]);
  expect(manifest.content_scripts.flatMap((script) => script.matches)).toEqual([
    "https://github.com/*",
    "https://gist.github.com/*",
  ]);
  for (const key of ["host_permissions", "optional_permissions", "optional_host_permissions", "background"]) {
    expect(manifest).not.toHaveProperty(key);
  }
});
