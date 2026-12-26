import type { Browser } from "../browser";

export const browser: Browser = {
  fontNames: async () => [],
  chooseFile: (input) => input.click(),
};
