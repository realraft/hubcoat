export interface FontSettings {
  /** The name of the font in use. Empty for GitHub's own font. */
  family: string;
  /** Whether code within sentences and titles uses the font too. */
  inline: boolean;
  ligatures: boolean;
}

export const NO_FONT: FontSettings = { family: "", inline: false, ligatures: false };

/** Leaves out every character that could end a quoted CSS string. */
const FONT_NAME = /^[\p{L}\p{M}\p{N} ._+&-]{1,100}$/u;

/** Whether the name is safe to use in CSS between quotes. */
export function isFontName(name: string): boolean {
  return FONT_NAME.test(name);
}
