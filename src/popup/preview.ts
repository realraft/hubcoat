import { pageVariables, syntaxStyles } from "../theme/github";
import { buildPalette } from "../theme/palette";
import type { Theme } from "../theme/types";

export interface Preview {
  menuBar: string;
  page: string;
  /**
   * Text, links and folders, the merge button, and what is closed or deleted. Not the colors of code,
   * because every theme gives those a different order: green can be for strings or for functions.
   */
  dots: string[];
}

/** GitHub's own colors, which popup.css has. */
export const GITHUB_PREVIEW: Preview = {
  menuBar: "var(--menuBar-bgColor)",
  page: "var(--bgColor-default)",
  dots: ["--fgColor-default", "--fgColor-accent", "--button-primary-bgColor-rest", "--fgColor-danger"].map((name) => `var(${name})`),
};

/** The colors that tell a theme apart, exactly as GitHub's pages get them. */
export function previewColors(theme: Theme): Preview {
  const palette = buildPalette(theme);
  const variables = pageVariables(palette);
  return {
    menuBar: palette.header,
    page: palette.page,
    dots: ["--fgColor-default", "--fgColor-accent", "--button-primary-bgColor-rest", "--bgColor-danger-emphasis"].map((name) => variables[name]!),
  };
}

/** The theme's italic, bold and underlined code, by GitHub's classes for code. */
export function tokenStyles(theme: Theme) {
  return syntaxStyles(theme.tokenRules, buildPalette(theme)).fontRules;
}
