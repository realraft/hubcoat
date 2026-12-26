export const COLOR_MODE = "data-color-mode";

/** Has GitHub's own color mode, which is light, dark or auto, while a theme overrides it. */
export const GITHUB_MODE = "data-hubcoat-github-mode";

/** What decides whether the page is light or dark, besides the operating system. */
export const MODE_ATTRIBUTES = [COLOR_MODE, GITHUB_MODE, "data-light-theme", "data-dark-theme"];

export function isLight(root: HTMLElement, systemIsLight: boolean): boolean {
  const mode = root.getAttribute(COLOR_MODE);
  const light = mode === "light" || (mode !== "dark" && systemIsLight);
  if (root.hasAttribute(GITHUB_MODE)) return light;
  // On GitHub, a dark theme can also be chosen for the light mode, and the other way around.
  const theme = root.getAttribute(light ? "data-light-theme" : "data-dark-theme");
  return theme ? theme.startsWith("light") : light;
}
