# Development

How to build hubcoat, test it and find your way around the code. To send in a change, read [Contributing](../CONTRIBUTING.md) too.

## Build and load

You need [Node.js](https://nodejs.org) 22 or later to build hubcoat, and 24.5 or later to run its tests.

```sh
git clone https://github.com/realraft/hubcoat.git
cd hubcoat
npm ci
npm run build
```

Then add it to your browser. If you also have hubcoat from a store, use a separate browser profile, so that the two do not get in each other's way.

**In Edge and other Chromium browsers:**

1. Open `edge://extensions`, or `chrome://extensions` in other browsers.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the new `dist` folder. The browser loads hubcoat from there each time it starts, so keep the folder where it is.

**In Firefox:**

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on…** and select `manifest.json` in the new `dist-firefox` folder.

Firefox removes a temporary add-on when it closes. Firefox Developer Edition, Nightly and ESR can keep it: set `xpinstall.signatures.required` to `false` in `about:config`, pack the contents of `dist-firefox` into a `.zip` file, and choose **Install Add-on From File…** in the menu of `about:addons`.

After a change, run `npm run build` again, choose **Reload** on the page where you added hubcoat, and reload any open GitHub tabs.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Builds the extension for Chromium in `dist`, and for Firefox in `dist-firefox` |
| `npm run package` | Builds the extension and packs it for the stores in `release` |
| `npm run typecheck` | Checks types |
| `npm test` | Runs the unit tests |
| `npm run test:browser` | Builds the extension and tests it in Chromium, including the rules for accessibility |
| `npm run test:firefox` | Builds the extension and tests in Firefox what can differ there |
| `npm run check:live` | Builds the extension and checks it on real GitHub pages |
| `npm run screenshots` | Builds the extension and retakes the pictures in `docs/images` |

Run `npx playwright install chromium` before the first browser test, and `npm run firefox:download` before the first test in Firefox. That Firefox is only for the tests, and separate from your own.

To run the browser tests in Edge instead, set the environment variable `HUBCOAT_CHANNEL` to `msedge`. To run the Firefox tests in another Firefox, set `HUBCOAT_FIREFOX` to the path of its program.

## Browsers

Nearly all code is the same for every browser. What differs is in `src/browsers`:

| File | What it has |
|---|---|
| `browser.ts` | What each browser has to provide |
| `chromium/` and `firefox/` | The code that provides it, and the entries that only this browser has in its manifest |

Shared code imports `#browser`, and the build puts in the code of the browser it builds for. The entries that all manifests have are in `src/manifest.json`. If something only goes wrong in Firefox, start in `src/browsers/firefox`. That code also uses elements of the popup by their id, and `popup.css` and `content.ts` have a few rules for Firefox, each with a comment that names it.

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

GitHub Actions runs three workflows, with results in the repository's **Actions** tab:

- **Checks** runs the type check, unit tests, and the tests in Chromium and Firefox for every pull request, and on every push to `main`. If a browser test fails, the run keeps the page's contents at that moment for 7 days, under **Artifacts**.
- **Live check** runs `check:live` every Monday, or when you choose **Run workflow** on its page. Each run keeps its screenshots for 14 days, under **Artifacts**. If the check fails, GitHub notifies whoever last edited its schedule.
- **Release** drafts a [release](#release) when a version tag is pushed.

For a pull request from an outside contributor, **Checks** waits until the maintainer has looked at the changes and chosen **Approve and run**.

In a public repository, GitHub turns the schedule off after 60 days without activity. To turn it back on, open **Live check** in the Actions tab and choose **Enable workflow**.

## Release

For the maintainer. The example is version 1.1.0.

1. In a pull request, run `npm version 1.1.0 --no-git-tag-version` and set the same version in `src/manifest.json`. Check the Firefox version with `npm run build` and `npx web-ext lint --source-dir dist-firefox`. It has one known warning, about Android.
2. After merging it, tag the new state of `main`:

   ```sh
   git switch main
   git pull
   git tag v1.1.0
   git push origin v1.1.0
   ```

   The **Release** workflow runs all checks again, then drafts a release with a `.zip` file for Chromium and one for Firefox. If something fails, there is no draft. Fix it, then move the tag to the fixed state.
3. Open the draft under **Releases**, say what is new for users, and publish it.
4. Upload the files to the stores: the one for Chromium to the Chrome Web Store, which Edge can use too, and the one for Firefox to Firefox Add-ons. Mozilla also asks for the source code. Upload **Source code (zip)** from the release, and point to [Build and load](#build-and-load) for the steps. The result is in `dist-firefox`.

## Test files

The tests use the themes, icon packs and fonts in `tests/fixtures` without installing them. Their licenses are next to the files.

| Files | License |
|---|---|
| Catppuccin and Dracula themes | MIT |
| Catppuccin Icons and Material Icon Theme | MIT |
| Hack Nerd Font Mono | MIT and Bitstream Vera |
| Cascadia Code, which has ligatures | SIL Open Font License |

Do not add proprietary themes or icons to the repository.
