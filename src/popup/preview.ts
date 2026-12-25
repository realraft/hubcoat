import { syntaxStyles } from "../theme/github";
import { buildPalette } from "../theme/palette";
import type { Theme } from "../theme/types";

export interface Preview {
  page: string;
  /** Normal text, keywords, strings and functions. */
  code: string[];
}

const SYNTAX = ["keyword", "string", "entity"].map((name) => `--prettylights-syntax-${name}`);

/** GitHub's own colors, which popup.css has. */
export const GITHUB_PREVIEW: Preview = {
  page: "var(--bgColor-default)",
  code: ["--fgColor-default", ...SYNTAX].map((name) => `var(${name})`),
};

/** The colors that tell a theme apart, exactly as GitHub's pages get them. */
export function previewColors(theme: Theme): Preview {
  const palette = buildPalette(theme);
  const { variables } = syntaxStyles(theme.tokenRules, palette);
  return { page: palette.page, code: [palette.text, ...SYNTAX.map((name) => variables[name]!)] };
}

/** The theme's italic, bold and underlined code, by GitHub's classes for code. */
export function tokenStyles(theme: Theme) {
  return syntaxStyles(theme.tokenRules, buildPalette(theme)).fontRules;
}
