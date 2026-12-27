# Development

You need [Node.js](https://nodejs.org) 24.5 or later. An older version can build hubcoat, but not run its unit tests. Run `npm ci` once, `npx playwright install chromium` before the first browser test, and `npm run firefox:download` before the first test in Firefox. That Firefox is only for the tests, and separate from your own.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Builds the extension for Chromium in `dist`, and for Firefox in `dist-firefox` |
| `npm run typecheck` | Checks types |
| `npm test` | Runs the unit tests |
| `npm run test:browser` | Builds the extension and tests it in Chromium, including the rules for accessibility |
| `npm run test:firefox` | Builds the extension and tests in Firefox what can differ there |
| `npm run check:live` | Builds the extension and checks it on real GitHub pages |
| `npm run screenshots` | Builds the extension and retakes the pictures in `docs/images` |

To run the browser tests in Edge instead, set the environment variable `HUBCOAT_CHANNEL` to `msedge`. To run the Firefox tests in another Firefox, set `HUBCOAT_FIREFOX` to the path of its program.

## Browsers

Nearly all code is the same for every browser. What differs is in `src/browsers`:

| File | What it has |
|---|---|
| `browser.ts` | What each browser has to provide |
| `chromium/` and `firefox/` | The code that provides it, and the entries that only this browser has in its manifest |

Shared code imports `#browser`, and the build puts in the code of the browser it builds for. The entries that all manifests have are in `src/manifest.json`. If something only goes wrong in Firefox, start in `src/browsers/firefox`. That code also uses elements of the popup by their id, and `popup.css` and `content.ts` have a few rules for Firefox, each with a comment that names it.

Before you submit the Firefox version to Mozilla, check it with `npx web-ext lint --source-dir dist-firefox`.

## Live check

`npm run check:live` opens public GitHub pages and saves screenshots to `live-check`. It fails if:

- GitHub has removed a variable that hubcoat sets
- GitHub has a fixed color that hubcoat misses
- a part of a page that hubcoat looks for, such as a file tree or a button, is not found anywhere
- the code font is not used where it should be
- a file or folder does not get its icon, or an icon that should stay GitHub's changes
- a changed file has no sign for its change
- the popup no longer has GitHub's colors and text font

It also lists colors that are not from the theme, which can be intended.

The check is not signed in, so it cannot see these pages. Look at them yourself from time to time, with a theme and a code font in use:

- the menu bar and the dashboard at github.com, and the menu bar on Gist with unread notifications
- **Files changed** in a pull request
- the editors for a file and for a gist
- a log in the **Actions** tab
- forms with text areas, selection lists or date fields, such as in your settings

`tests/live/selectors.spec.ts` lists what belongs to these pages.

## When GitHub changes its design

1. Run `npm run check:live` to see what changed.
2. Update `src/theme/github.ts`, which holds nearly everything that depends on GitHub's markup, or the colors at the top of `src/popup/popup.css`. The place of the signs for changed files is in `src/content/icons.ts`.

## Screenshots

Run `npm run screenshots` after a change to how the popup or the themed pages look. It opens public pages of the vscode repository, so it needs a network connection. The fonts Cascadia Code and Hack Nerd Font Mono have to be installed.

Look at the pictures before you commit them. `docs/images/banner.png` is not a screenshot and stays as it is.

## Automatic checks

GitHub Actions runs two workflows, with results in the repository's **Actions** tab:

- **Checks** runs the type check, unit tests, and the tests in Chromium and Firefox for every pull request, and on every push to `main`. If a browser test fails, the run keeps the page's contents at that moment for 7 days, under **Artifacts**.
- **Live check** runs `check:live` every Monday, or when you choose **Run workflow** on its page. Each run keeps its screenshots for 14 days, under **Artifacts**. If the check fails, GitHub notifies whoever last edited its schedule.

For a pull request from an outside contributor, **Checks** waits until the maintainer has looked at the changes and chosen **Approve and run**.

In a public repository, GitHub turns the schedule off after 60 days without activity. To turn it back on, open **Live check** in the Actions tab and choose **Enable workflow**.

## Test files

The tests use the themes, icon packs and fonts in `tests/fixtures` without installing them. Their licenses are next to the files.

| Files | License |
|---|---|
| Catppuccin and Dracula themes | MIT |
| Catppuccin Icons and Material Icon Theme | MIT |
| Hack Nerd Font Mono | MIT and Bitstream Vera |
| Cascadia Code, which has ligatures | SIL Open Font License |

Do not add proprietary themes or icons to the repository.
