export interface TokenSettings {
  foreground?: string;
  background?: string;
  fontStyle?: string;
}

export interface ThemeTokenRule {
  scope?: string | string[];
  settings: TokenSettings;
}

export interface ThemeRecord {
  id: string;
  name: string;
  colors: Record<string, string>;
  tokenRules: ThemeTokenRule[];
}
