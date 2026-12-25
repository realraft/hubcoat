# Hubcoat

Use your Visual Studio Code color theme and code font on GitHub. Import a theme file, and `github.com` takes on its colors: page, header, side bars, menus, buttons, statuses, diffs and code. Add a font, and GitHub shows code in it.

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

1. Get the theme's `.vsix` package, as described [below](#get-a-theme-file). A `.json` color theme file works too.
2. Select the Hubcoat icon in the toolbar. If it is hidden, look under the **Extensions** button.
3. Choose **Import theme…** and select the file. If no theme is in use yet, the first one in the file is applied right away.

Each theme in the list has a small preview, like a tiny GitHub page: the menu bar on top, and below it the page color with dots for text, links and folders, the merge button, and closed or deleted items, always in that order.

On the **Themes** tab, click a theme to use it, or **Primer**, the name of GitHub's own design, to go back to GitHub's colors. Open GitHub tabs change immediately, and so does the popup, which uses the same colors and only strengthens text that would be hard to read. The **×** button removes a theme. Importing a newer version of a theme replaces the old one.

### Get a theme file

**From VS Code.** This works for every theme in the Visual Studio Marketplace. The Marketplace website itself no longer offers the download.

1. In VS Code, open the **Extensions** view (`Ctrl+Shift+X`) and search for the theme.
2. Right-click it in the results and choose **Download VSIX**. You do not have to install it.
3. Choose a folder to save it in.

Microsoft describes this under [Common questions](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_common-questions) in its guide to extensions.

**From the theme's GitHub repository.** Many themes attach the package to their releases. Look under **Assets** for a file that ends in `.vsix`, for example at [Catppuccin](https://github.com/catppuccin/vscode/releases) or [Dracula](https://github.com/dracula/visual-studio-code/releases).

### Use your editor's font for code

The popup's **Code fonts** tab changes the font of code on GitHub, with or without a theme: files, blame, diffs, code blocks and the code editor. Everything else keeps GitHub's fonts.

1. Choose **Add font…**. The page that opens lists the fixed-width fonts installed on your computer, each in its own font. Search for one, or turn off **Only show fixed-width fonts** to see the others too.
2. Click a font. It joins your list and is used right away.
3. Turn on **Use for inline code** to also use it for `code` within sentences and titles.
4. Turn on **Ligatures** to draw combinations such as `!=` as one symbol. This is only available for fonts that have them. VS Code leaves them off unless you change its settings.

The code sample below the settings shows the result, in your theme's colors.

Your list works like the one for themes. Its first font is the one GitHub uses on your computer, marked **GitHub default**. The **×** button only takes a font off the list, and leaves it installed.

Only installed fonts can be used, so a font has to be installed on every computer you use it on. A font made for text instead of code makes columns uneven.

## What to expect

- **Syntax colors are close, not identical.** GitHub sorts code into about 20 colored categories, while VS Code themes can have hundreds of rules. For example, GitHub does not distinguish numbers from many method names.
- **Main buttons use the theme's green,** and statuses use its green, red, and purple or magenta, so that they keep their meaning.
- **GitHub's themes for color blindness still count.** If you have chosen one in GitHub's appearance settings, the theme's blue stands for green, and its orange for red where red is hard to see.
- **Issue labels keep their own colors,** because each repository chooses them.
- **Strongly colored borders are toned down,** because GitHub draws many more borders than VS Code.
- **Unusable values are skipped.** The popup tells you when a theme contains some.
- **Only `github.com` is themed,** and only its signed-in pages are fully covered. `gist.github.com` and GitHub Enterprise addresses are not.

## Privacy

Themes, and the names of the fonts you add, stay in your browser. So does whether your GitHub is light or dark, which the popup uses to match it. The extension makes no network requests, not even for fonts, never runs code from a theme package, and can only access `https://github.com/`. It asks the browser for the names of your installed fonts only to list them when you add one.

## Development

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks types |
| `npm test` | Runs the unit tests |
| `npm run test:browser` | Builds the extension and tests it in Chromium |
| `npm run check:live` | Opens public GitHub pages and saves screenshots to `live-check`. Fails if GitHub has removed a variable that Hubcoat sets, or has a fixed color that Hubcoat misses. Checks the code font there too, and that the popup still has GitHub's colors and text font. Also lists colors that are not from the theme, which can be intended |

Run `npx playwright install chromium` once before the browser tests. To run them in Edge instead, set the environment variable `HUBCOAT_CHANNEL` to `msedge`.

If GitHub changes its design, run `npm run check:live` and update `src/theme/github.ts`, which holds everything that depends on GitHub's markup, or the colors at the top of `src/popup/popup.css`. Increase `CSS_VERSION` in `src/theme/css.ts` whenever the generated CSS changes.

GitHub Actions runs two workflows, with results in the repository's **Actions** tab:

- **Checks** runs the type check, unit tests and browser tests on every push.
- **Live check** runs `check:live` every Monday, or when you choose **Run workflow** on its page. Each run keeps its screenshots for 14 days, under **Artifacts**. If the check fails, GitHub notifies whoever last edited its schedule.

In a public repository, GitHub turns the schedule off after 60 days without activity. To turn it back on, open **Live check** in the Actions tab and choose **Enable workflow**.

The theme packages in `tests/fixtures` are MIT licensed. Of the fonts there, Hack Nerd Font Mono is under the MIT and Bitstream Vera licenses, and Cascadia Code, which has ligatures, is under the SIL Open Font License. The tests use them without installing them. The licenses are next to the files. Do not add proprietary themes to the repository.

## Credits

Created by [realraft](https://github.com/realraft) and built with [Claude Code](https://claude.com/claude-code), using Claude Opus 5.6 by Anthropic.
