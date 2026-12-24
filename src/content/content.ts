import { APPLIED_KEY, type Applied } from "../storage";
import { startTheming } from "./theming";

startTheming(document.documentElement, {
  read: async () => (await chrome.storage.local.get(APPLIED_KEY))[APPLIED_KEY] as Applied | null | undefined,
  onChange: (listener) => {
    chrome.storage.local.onChanged.addListener((changes) => {
      const change = changes[APPLIED_KEY];
      if (change) listener(change.newValue as Applied | null | undefined);
    });
  },
});
