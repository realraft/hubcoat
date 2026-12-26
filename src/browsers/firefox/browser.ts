import type { Browser } from "../browser";
import { chooseFile, continueImport } from "./import-tab";

export const browser: Browser = {
  fontNames: async () => [],
  chooseFile,
  onShown: continueImport,
};
