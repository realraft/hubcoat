/**
 * Firefox closes the popup when a file window opens, which would stop the import. So the import moves to a tab with the same page.
 * https://bugzilla.mozilla.org/show_bug.cgi?id=1292701
 */
import { create, element } from "../../popup/elements";

export function chooseFile(input: HTMLInputElement): void {
  if (chrome.extension.getViews({ type: "popup" }).includes(window)) void openTab();
  else input.click();
}

/** The address says which tab of the settings to show. */
async function openTab(): Promise<void> {
  const selected = document.querySelector("[role=tab][aria-selected=true]")!;
  await chrome.tabs.create({ url: `popup.html#${selected.id}` });
  window.close();
}

/** In a tab opened by the popup, asks for the button again, because browsers only open a file window after a click on the same page. */
export function continueImport(): void {
  const tab = location.hash && document.querySelector<HTMLElement>(`[role=tab]${location.hash}`);
  if (!tab) return;
  // Loading the page again does not ask again.
  history.replaceState(null, "", location.pathname);
  tab.click();
  const button = element("import");
  const hint = create("p", {
    id: "import-hint", className: "help", textContent: "Firefox can only open files from a tab. Choose the button below once more to select yours.",
  });
  button.before(hint);
  button.setAttribute("aria-describedby", hint.id);
  button.focus();
  element("file").addEventListener("change", () => {
    hint.remove();
    button.removeAttribute("aria-describedby");
  }, { once: true });
}
