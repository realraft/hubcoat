import { expect, test } from "vitest";
import manifest from "../../src/manifest.json";

test("requests only local storage and github.com", () => {
  expect(manifest.permissions).toEqual(["storage"]);
  expect(manifest.content_scripts.flatMap((script) => script.matches)).toEqual([
    "https://github.com/*",
  ]);
  for (const key of ["host_permissions", "optional_permissions", "optional_host_permissions", "background"]) {
    expect(manifest).not.toHaveProperty(key);
  }
});
