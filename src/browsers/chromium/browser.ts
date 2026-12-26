import type { Browser } from "../browser";

export const browser: Browser = {
  fontNames: async () => (await chrome.fontSettings.getFontList()).map(({ fontId }) => fontId),
  chooseFile: (input) => input.click(),
};
