import { APPLIED_KEY, type Applied, saveGitHubMode } from "../storage";
import { FIXED_MODE_SELECTOR, SIGNED_IN_SELECTOR } from "../theme/github";
import { COLOR_MODE } from "./modes";
import { startTheming } from "./theming";

const storage = chrome.storage.local;
const root = document.documentElement;

const githubMode = startTheming(root, {
  read: async () => (await storage.get(APPLIED_KEY))[APPLIED_KEY] as Applied | null | undefined,
  onChange: (listener) => {
    storage.onChanged.addListener((changes) => {
      const change = changes[APPLIED_KEY];
      if (change) listener(change.newValue as Applied | null | undefined);
    });
  },
});

// The popup looks like the user's GitHub, but only GitHub's pages know whether that is light or dark.
document.addEventListener("DOMContentLoaded", () => {
  void rememberMode();
  new MutationObserver(() => void rememberMode()).observe(root, { attributeFilter: [COLOR_MODE] });
});

async function rememberMode(): Promise<void> {
  if (!document.querySelector(SIGNED_IN_SELECTOR) || document.querySelector(FIXED_MODE_SELECTOR)) return;
  try {
    await saveGitHubMode(storage, githubMode());
  } catch (error) {
    console.error("hubcoat could not save whether GitHub is light or dark.", error);
  }
}
