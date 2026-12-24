import { syntaxStyles } from "./github";
import { buildPalette } from "./palette";
import type { Theme } from "./types";

export interface Preview {
  page: string;
  /** Normal text, keywords, strings and functions. */
  code: string[];
}

/** The colors that tell a theme apart, exactly as GitHub's pages get them. */
export function previewColors(theme: Theme): Preview {
  const palette = buildPalette(theme);
  const { variables } = syntaxStyles(theme.tokenRules, palette);
  const syntax = ["keyword", "string", "entity"].map((name) => variables[`--prettylights-syntax-${name}`]!);
  return { page: palette.page, code: [palette.text, ...syntax] };
}
