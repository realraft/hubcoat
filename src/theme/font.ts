export interface FontSettings {
  /** A font name, or a list as in VS Code's "editor.fontFamily". Empty for GitHub's own font. */
  family: string;
  /** Whether code within sentences and titles uses the font too. */
  inline: boolean;
  ligatures: boolean;
}

export const NO_FONT: FontSettings = { family: "", inline: false, ligatures: false };

const MAX_NAMES = 10;

/** Leaves out every character that could end a quoted CSS string. */
const FONT_NAME = /^[\p{L}\p{M}\p{N} ._+&-]{1,100}$/u;

/** The names in the text, without quotes, or null if it contains something that cannot be a font name. */
export function fontNames(text: string): string[] | null {
  const names = text
    .split(",")
    .map((part) => part.trim().replace(/^(["'])(.*)\1$/, "$2").trim())
    .filter((name) => name !== "");
  return names.length <= MAX_NAMES && names.every((name) => FONT_NAME.test(name)) ? names : null;
}

/** "monospace" stands for the browser's own choice of font, and is only understood without quotes. */
export function isGeneric(name: string): boolean {
  return name.toLowerCase() === "monospace";
}
