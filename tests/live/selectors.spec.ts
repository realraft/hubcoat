import { expect, test } from "../browser/extension";
import {
  CHECKS_SELECTOR, CODE_SELECTORS, DEFAULT_BUTTON_SELECTORS, FILE_ICON_SELECTOR, FIXED_MODE_SELECTOR, GIST_UNREAD_SELECTOR, HEADER_SELECTORS, INLINE_CODE_SELECTORS,
  INPUT_SELECTORS, LOG_SELECTOR, LOG_TEXT_ON_COLOR, SIDE_BAR_SELECTORS, SIGNED_IN_SELECTOR,
} from "../../src/theme/github";
import { PAGES } from "./pages";

const SELECTORS = [
  ...HEADER_SELECTORS, ...SIDE_BAR_SELECTORS, ...INPUT_SELECTORS, ...DEFAULT_BUTTON_SELECTORS, ...CODE_SELECTORS, LOG_SELECTOR,
  LOG_TEXT_ON_COLOR, ...INLINE_CODE_SELECTORS, FILE_ICON_SELECTOR, FIXED_MODE_SELECTOR, SIGNED_IN_SELECTOR, CHECKS_SELECTOR, GIST_UNREAD_SELECTOR,
];

/** Pages that are only needed to find a selector, in addition to the ones that all checks use. */
const MORE_PAGES = [
  "https://github.com/cli/cli/pulls",
  "https://github.com/cli/cli/discussions",
  // Has code in its title.
  "https://github.com/cli/cli/issues/15451",
  "https://github.com/features",
];

/** What this check cannot find, because it is not signed in. docs/DEVELOPMENT.md says where to look at it by hand. */
const ONLY_SIGNED_IN = [
  SIGNED_IN_SELECTOR,
  ".AppHeader",
  // Gist, with unread notifications.
  GIST_UNREAD_SELECTOR,
  // The dashboard.
  ".feed-left-sidebar",
  // "Files changed" in a pull request.
  '#diff-comparison-viewer-container [class*="PageLayout-PaneWrapper"]:not([data-position="end"])',
  '[class*="diffText__"]',
  '[class*="diffHunkText__"]',
  '[class*="newDiffLineNumber__"]',
  // Editors for files and gists.
  ".cm-scroller",
  ".CodeMirror",
  ".file-editor-textarea",
  // Logs of GitHub Actions.
  LOG_SELECTOR,
  LOG_TEXT_ON_COLOR,
  // Forms.
  ".FormControl-select",
  ".FormControl-textarea",
  ".date-input-native",
];

test("GitHub's pages still have everything that hubcoat looks for", async ({ context }) => {
  const pages = await Promise.all([...Object.values(PAGES), ...MORE_PAGES].map(async (url) => {
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: "load" });
    expect(response?.status(), url).toBe(200);
    return page;
  }));

  const notFound = async () => {
    const found = await Promise.all(pages.map((page) =>
      page.evaluate((selectors) => selectors.filter((selector) => document.querySelector(selector)), SELECTORS)));
    return SELECTORS.filter((selector) => !found.flat().includes(selector) && !ONLY_SIGNED_IN.includes(selector));
  };
  // Some parts are added after the page has loaded.
  await expect.poll(notFound, { message: "selectors that match nothing", timeout: 20_000 }).toEqual([]);
  expect(ONLY_SIGNED_IN.filter((selector) => !SELECTORS.includes(selector)), "selectors that hubcoat no longer has").toEqual([]);
});
