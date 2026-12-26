/** What differs between browsers. Each has a folder here, and the build puts its file in place of "#browser". */
export interface Browser {
  /** The names of fonts to offer. Some may not be installed, or not be fonts for text. */
  fontNames(): Promise<string[]>;
  /** Whether these are all installed fonts. If not, others can be found by their full name. */
  listsAllFonts: boolean;
  /** Lets the user choose a file to import, which the input then has. */
  chooseFile(input: HTMLInputElement): void;
  /** Runs once the popup shows the saved settings. */
  onShown?(): void;
}
