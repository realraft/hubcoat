/** The longest the page may stay hidden while the theme and the icons are being read. Slow computers need more than 200 ms for the icons. */
const MAX_HIDDEN_MS = 400;

/** Hides the page until it is ready, so that GitHub's own look is not seen first. */
export async function hideUntil(root: HTMLElement, ready: Promise<unknown>): Promise<void> {
  const cover = document.createElement("style");
  cover.textContent = ":root { visibility: hidden !important; }";
  root.append(cover);
  const timer = setTimeout(() => cover.remove(), MAX_HIDDEN_MS);
  await ready.catch(() => {});
  clearTimeout(timer);
  cover.remove();
}
