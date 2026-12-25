import { APPLIED_KEY, type Applied, ICON_PACK_KEY, ICON_SETTINGS_KEY, iconsKey, loadIconPack, loadIconSettings, saveGitHubMode } from "../storage";
import { FIXED_MODE_SELECTOR, SIGNED_IN_SELECTOR } from "../theme/github";
import { hideUntil } from "./cover";
import { startIcons } from "./icons";
import { COLOR_MODE } from "./modes";
import { startTheming } from "./theming";

const storage = chrome.storage.local;
const root = document.documentElement;

const theming = startTheming(root, {
  read: async () => (await storage.get(APPLIED_KEY))[APPLIED_KEY] as Applied | null | undefined,
  onChange: (listener) => {
    storage.onChanged.addListener((changes) => {
      const change = changes[APPLIED_KEY];
      if (change) listener(change.newValue as Applied | null | undefined);
    });
  },
});

const icons = startIcons(root, {
  read: async () => {
    const [pack, settings] = await Promise.all([loadIconPack(storage), loadIconSettings(storage)]);
    return pack && { pack, settings };
  },
  onChange: (listener) => {
    let id: unknown;
    void storage.get(ICON_PACK_KEY).then((saved) => (id ??= saved[ICON_PACK_KEY]));
    storage.onChanged.addListener((changes) => {
      if (changes[ICON_PACK_KEY]) id = changes[ICON_PACK_KEY].newValue;
      // A newer version of the pack in use counts too.
      if (changes[ICON_PACK_KEY] || changes[ICON_SETTINGS_KEY] || changes[iconsKey(String(id))]) listener();
    });
  },
});

void hideUntil(root, Promise.all([theming.ready, icons]));

// The popup looks like the user's GitHub, but only GitHub's pages know whether that is light or dark.
document.addEventListener("DOMContentLoaded", () => {
  void rememberMode();
  new MutationObserver(() => void rememberMode()).observe(root, { attributeFilter: [COLOR_MODE] });
});

async function rememberMode(): Promise<void> {
  if (!document.querySelector(SIGNED_IN_SELECTOR) || document.querySelector(FIXED_MODE_SELECTOR)) return;
  try {
    await saveGitHubMode(storage, theming.githubMode());
  } catch (error) {
    console.error("hubcoat could not save whether GitHub is light or dark.", error);
  }
}
