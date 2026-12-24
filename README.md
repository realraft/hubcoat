# Hubcoat

Use your Visual Studio Code color theme on GitHub. Import a theme file, and `github.com` takes on its colors: page, header, side bars, menus, buttons, statuses, diffs and code.

It works in Microsoft Edge and other Chromium browsers, version 123 or later.

## Install

You need [Node.js](https://nodejs.org) 22 or later to build the extension.

1. Run `npm ci`.
2. Run `npm run build`. This creates the `dist` folder.
3. Open `edge://extensions` and turn on **Developer mode**.
4. Choose **Load unpacked** and select the `dist` folder.

Edge loads the extension from that folder each time it starts, so keep the folder where it is.

**On a computer without Node.js,** copy the built `dist` folder there and follow steps 3 and 4.

**To update,** build again, choose **Reload** on the extension's card in `edge://extensions`, open the extension's popup once, and reload any open GitHub tabs.

## Use

1. Get a theme file:
   - a `.vsix` package, such as one downloaded from the Visual Studio Marketplace or [Open VSX](https://open-vsx.org), or
   - a `.json` color theme file.
2. Select the Hubcoat icon in the toolbar. If it is hidden, look under the **Extensions** button.
3. Choose **Import theme…** and select the file. If no theme is active yet, the first one in the file is applied right away.

Each theme in the list has a small preview: its page color, with dots for its text, keyword, string and function colors.

On the **Themes** tab you can also switch themes, remove them, or turn off **Theme GitHub** to see GitHub's own colors. Open GitHub tabs change immediately. Importing a newer version of a theme replaces the old one.

### Use your editor's font for code

The popup's **Font** tab changes the font of code on GitHub, with or without a theme: files, blame, diffs, code blocks and the code editor. Everything else keeps GitHub's fonts.

1. Enter the name of a font that is installed on your computer, such as `Cascadia Code`, and press Enter. To use the same font as VS Code, open its settings, search for `editor.fontFamily`, and copy the whole value.
2. Turn on **Use for inline code** to also use it for `code` within sentences and titles.
3. Turn on **Ligatures** to draw combinations such as `!=` as one symbol, if the font has them. VS Code leaves them off unless you change its settings.

Clear the field to go back to GitHub's own font. The font has to be installed on every computer you use it on. A font made for text instead of code makes columns uneven.

## What to expect

- **Syntax colors are close, not identical.** GitHub sorts code into about 20 colored categories, while VS Code themes can have hundreds of rules. For example, GitHub does not distinguish numbers from many method names.
- **Main buttons use the theme's green,** and statuses use its green, red, and purple or magenta, so that they keep their meaning.
- **Issue labels keep their own colors,** because each repository chooses them.
- **Strongly colored borders are toned down,** because GitHub draws many more borders than VS Code.
- **Unusable values are skipped.** The popup tells you when a theme contains some.
- **Only `github.com` is themed,** and only its signed-in pages are fully covered. `gist.github.com` and GitHub Enterprise addresses are not.

## Privacy

Themes stay in your browser. The extension makes no network requests, not even for fonts, never runs code from a theme package, and can only access `https://github.com/`.

## Development

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks types |
| `npm test` | Runs the unit tests |
| `npm run test:browser` | Builds the extension and tests it in Chromium |
| `npm run check:live` | Opens public GitHub pages and saves screenshots to `live-check`. Fails if GitHub has removed a variable that Hubcoat sets, or has a fixed color that Hubcoat misses. Checks the code font there too. Also lists colors that are not from the theme, which can be intended |

Run `npx playwright install chromium` once before the browser tests. To run them in Edge instead, set the environment variable `HUBCOAT_CHANNEL` to `msedge`.

If GitHub changes its design, run `npm run check:live` and update `src/theme/github.ts`, which holds everything that depends on GitHub's markup. Increase `CSS_VERSION` in `src/theme/css.ts` whenever the generated CSS changes.

GitHub Actions runs two workflows, with results in the repository's **Actions** tab:

- **Checks** runs the type check, unit tests and browser tests on every push.
- **Live check** runs `check:live` every Monday, or when you choose **Run workflow** on its page. Each run keeps its screenshots for 14 days, under **Artifacts**. If the check fails, GitHub notifies whoever last edited its schedule.

In a public repository, GitHub turns the schedule off after 60 days without activity. To turn it back on, open **Live check** in the Actions tab and choose **Enable workflow**.

The theme packages in `tests/fixtures` are MIT licensed. The font there, Hack Nerd Font Mono, is under the MIT and Bitstream Vera licenses, and the tests use it without installing it. The licenses are next to the files. Do not add proprietary themes to the repository.

## Credits

Created by [realraft](https://github.com/realraft) and built with [Claude Code](https://claude.com/claude-code), using Claude Opus 5.6 by Anthropic.
