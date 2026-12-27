import { APPLIED_KEY, ICON_PACK_KEY, ICON_SETTINGS_KEY, iconsKey, loadIconPack, loadIconSettings, type SavedApplied, saveGitHubMode } from "../storage";
import { COLOR_MODE, FIXED_MODE_SELECTOR, SIGNED_IN_SELECTOR } from "../theme/github";
import { hideUntil } from "./cover";
import { startIcons } from "./icons";
import { startTheming } from "./theming";

const storage = chrome.storage.local;
const root = document.documentElement;

const theming = startTheming(root, {
  read: readApplied,
  onChange: (listener) => {
    storage.onChanged.addListener((changes) => {
      const change = changes[APPLIED_KEY];
      if (change) listener(change.newValue as SavedApplied);
    });
    onReturn(async () => listener(await readApplied()));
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
      if ([ICON_PACK_KEY, ICON_SETTINGS_KEY, iconsKey(String(id))].some((key) => isDifferent(changes[key]))) listener();
    });
    onReturn(async () => listener());
  },
});

void hideUntil(root, Promise.all([theming.ready, icons]));

// The popup looks like the user's GitHub, but only GitHub's pages know whether that is light or dark.
document.addEventListener("DOMContentLoaded", () => {
  void rememberMode();
  new MutationObserver(() => void rememberMode()).observe(root, { attributeFilter: [COLOR_MODE] });
});

async function readApplied(): Promise<SavedApplied> {
  return (await storage.get(APPLIED_KEY))[APPLIED_KEY] as SavedApplied;
}

/** Firefox also reports values that were saved again without a change. */
function isDifferent(change?: chrome.storage.StorageChange): boolean {
  return change !== undefined && JSON.stringify(change.oldValue) !== JSON.stringify(change.newValue);
}

/** Runs when the user goes back to a page that the browser kept. Firefox does not tell such a page what changed in the meantime. */
function onReturn(action: () => Promise<void>): void {
  addEventListener("pageshow", ({ persisted }) => {
    if (persisted) action().catch((error: unknown) => console.error("hubcoat could not look for changes.", error));
  });
}

async function rememberMode(): Promise<void> {
  if (!document.querySelector(SIGNED_IN_SELECTOR) || document.querySelector(FIXED_MODE_SELECTOR)) return;
  try {
    await saveGitHubMode(storage, theming.githubMode());
  } catch (error) {
    console.error("hubcoat could not save whether GitHub is light or dark.", error);
  }
}
