import { installThemeContentScript } from "./themes/content-controller";

const controller = installThemeContentScript(
  document,
  chrome.storage.local,
  chrome.storage.onChanged,
);

void controller.ready.catch((error: unknown) => {
  console.error("GitHub ThemeBridge could not initialize page styling.", error);
});
