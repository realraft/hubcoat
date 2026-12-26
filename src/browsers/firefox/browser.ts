import type { Browser } from "../browser";
import { CODE_FONTS } from "./code-fonts";
import { chooseFile, continueImport } from "./import-tab";

export const browser: Browser = {
  // Firefox does not tell extensions which fonts are installed.
  fontNames: async () => CODE_FONTS,
  listsAllFonts: false,
  chooseFile,
  onShown: continueImport,
};
