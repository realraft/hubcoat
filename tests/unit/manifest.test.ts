import { expect, test } from "vitest";
import packageInfo from "../../package.json";
import chromium from "../../src/browsers/chromium/manifest.json";
import firefox from "../../src/browsers/firefox/manifest.json";
import shared from "../../src/manifest.json";

test.each([
  { browser: "Chromium", own: chromium, permissions: ["storage", "fontSettings"] },
  { browser: "Firefox", own: firefox, permissions: ["storage"] },
])("requests only what it needs in $browser: GitHub, Gist and $permissions", ({ own, permissions }) => {
  const manifest = { ...shared, ...own };
  expect(manifest.permissions).toEqual(permissions);
  expect(manifest.content_scripts.flatMap((script) => script.matches)).toEqual([
    "https://github.com/*",
    "https://gist.github.com/*",
  ]);
  for (const key of ["host_permissions", "optional_permissions", "optional_host_permissions"]) {
    expect(manifest).not.toHaveProperty(key);
  }
});

test("tells Firefox that no data is collected, and gives it a background script instead of a service worker", () => {
  expect(firefox.browser_specific_settings.gecko.data_collection_permissions).toEqual({ required: ["none"] });
  expect(firefox.background).toEqual({ scripts: ["background.js"] });
});

test("has the same version and description as the package", () => {
  expect(shared).toMatchObject({ version: packageInfo.version, description: packageInfo.description });
});
