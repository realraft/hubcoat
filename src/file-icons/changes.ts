import { CHANGED_FILE_ICONS } from "../theme/github";

export interface IconSettings {
  /** Whether files in the trees of pull requests and commits get the pack's icons too, with a sign for what happened to them. */
  changedFiles: boolean;
  /** Whether that sign is at the end of the row instead of beside the icon. */
  signAtEnd: boolean;
}

export const DEFAULT_ICON_SETTINGS: IconSettings = { changedFiles: true, signAtEnd: false };

/** The CSS that draws the sign of one of GitHub's icons for changed files on an element: its shape, cut out of its color. */
export function signStyle(icon: keyof typeof CHANGED_FILE_ICONS): string {
  const { sign, color } = CHANGED_FILE_ICONS[icon];
  const shape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="${sign}" fill="none" stroke="#000" stroke-width="1.6"/></svg>`;
  return `flex: none; width: 10px; height: 10px; background: ${color}; mask: url("data:image/svg+xml,${encodeURIComponent(shape)}") center / contain no-repeat; forced-color-adjust: none;`;
}
