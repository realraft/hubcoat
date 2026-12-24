export type ThemeType = "light" | "dark";

export interface TokenRule {
  /** TextMate scope selectors. Empty for the rule that sets the default text style. */
  scopes: string[];
  foreground?: string;
  /** Space-separated styles. An empty string means "no styles", as in VS Code. */
  fontStyle?: string;
}

export interface Theme {
  /** Stays the same when the same theme is imported again. */
  id: string;
  name: string;
  type: ThemeType;
  /** VS Code color ids, with values as #rrggbb or #rrggbbaa. */
  colors: Record<string, string>;
  tokenRules: TokenRule[];
}

export interface ImportedTheme {
  theme: Theme;
  /** How many values could not be used. */
  skipped: number;
  notes: string[];
}

export interface ImportResult {
  imported: ImportedTheme[];
  failed: { name: string; reason: string }[];
}

/** An error whose message is written for the user. */
export class ImportError extends Error {}
