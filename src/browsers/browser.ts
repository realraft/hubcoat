/** What differs between browsers. Each has a folder here, and the build puts its file in place of "#browser". */
export interface Browser {
  /** The names of the installed fonts. Some may not be fonts for text. */
  fontNames(): Promise<string[]>;
  /** Lets the user choose a file to import, which the input then has. */
  chooseFile(input: HTMLInputElement): void;
  /** Runs once the popup shows the saved settings. */
  onShown?(): void;
}
