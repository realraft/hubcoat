# Guide

- [Get a theme or icon pack](#get-a-theme-or-icon-pack)
- [Use a theme](#use-a-theme)
- [Use file icons](#use-file-icons)
- [Use your code font](#use-your-code-font)
- [Use the popup with the keyboard](#use-the-popup-with-the-keyboard)
- [What to expect](#what-to-expect)
- [What hubcoat stores](#what-hubcoat-stores)
- [Update hubcoat](#update-hubcoat)
- [Keep hubcoat in Firefox](#keep-hubcoat-in-firefox)
- [Use it on a computer without Node.js](#use-it-on-a-computer-without-nodejs)

## Get a theme or icon pack

You need its `.vsix` package. For a color theme, a `.json` file works too.

### From VS Code

This works for everything in the Visual Studio Marketplace. The Marketplace website itself no longer offers the download.

1. In VS Code, open the **Extensions** view (`Ctrl+Shift+X`) and search for the theme or icon pack.
2. Right-click it in the results and choose **Download VSIX**. You do not have to install it.
3. Choose a folder to save it in.

Microsoft describes this under [Common questions](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_common-questions) in its guide to extensions.

### From its GitHub repository

Many projects attach the package to their releases. Look under **Assets** for a file that ends in `.vsix`, for example at [Catppuccin](https://github.com/catppuccin/vscode/releases) or [Dracula](https://github.com/dracula/visual-studio-code/releases).

### VS Code's own themes

Themes that come with VS Code, such as Dark Modern, have no package to download. VS Code can save the one you use as a file:

1. In VS Code, use the theme, then open the Command Palette (`Ctrl+Shift+P`).
2. Run **Developer: Generate Color Theme From Current Settings**. A new file opens.
3. Save it with the theme's name and `.json` at the end, for example `Dark Modern.json`.

This works for every other theme too, and includes your own color changes.

## Use a theme

1. Select the hubcoat icon in the toolbar. If it is hidden, look under the **Extensions** button.
2. Choose **Import theme…** and select the file. Its themes are added to the list.
3. Click a theme in the list to use it. Open GitHub tabs change immediately.

In Firefox, the import button opens hubcoat in a tab, because Firefox closes the popup when you select a file. Choose the button once more there.

**To go back to GitHub's colors,** click **Primer** at the top of the list. That is the name of GitHub's own design.

**To remove a theme,** choose its **×** button.

**To update a theme,** import its newer version. It replaces the old one, also if the browser added a number to the file's name.

### Switch between a light and a dark theme

Turn on **Switch with my system's light and dark mode** below the list to use two themes, as VS Code can too:

- Click a light theme to use it in light mode. A sun appears beside it.
- Click a dark theme to use it in dark mode. A moon appears beside it.

The highlighted theme is the one that shows right now. When your system changes, so do open GitHub tabs. GitHub's own light or dark setting makes no difference.

If you choose only one theme, GitHub has its own colors in the other mode. **Primer** brings them back in both modes. When you turn the setting off, the theme that shows at that moment stays.

If the theme does not change with your system, look for a light or dark setting in your browser. In Edge, it is **Overall appearance** under `edge://settings/appearance`. It comes before your system's.

### Previews

Each theme's preview is like a tiny GitHub page. The menu bar is on top. Below it is the page color, with dots that are always in the same order:

1. Text
2. Links and folders
3. The merge button
4. Closed or deleted items

The popup uses the theme's colors too, and only strengthens text that would be hard to read.

## Use file icons

The **File icons** tab replaces GitHub's file and folder icons with those of an icon pack, with or without a theme. VS Code calls these packs file icon themes. The icons appear in file lists, in the file tree, in the file search, and in the list of files in pull requests and commits.

1. Choose **Import icons…** and select the pack's `.vsix` file. Its packs are added to the list.
2. Click a pack in the list to use it. Open GitHub tabs change immediately.

Each pack's preview shows its icons for a folder, a JavaScript file, a JSON file and a Markdown file.

**To go back to GitHub's icons,** click **Octicons** at the top of the list. That is the name of GitHub's own icons.

**To remove or update a pack,** do the same as for a theme.

Two settings are available while one of your packs is in use:

- **Use in pull requests and commits** also gives changed files the pack's icons. A sign says what happened to each file: **+** added, **±** changed, **−** deleted, or an arrow for renamed. If you turn it off, these files keep GitHub's icons, which say the same.
- **Show + and − at the end of the row** belongs to the setting above it, and moves the signs there. Otherwise they are beside the icons. If you are not signed in to GitHub, pull requests always have GitHub's own signs at the end.

The preview below the settings shows the same two files in a repository and in a pull request or commit.

Some packages contain both color themes and icons. You can import them from any tab, and get everything that is in them.

Packs that draw their icons with a font do not work, because GitHub does not allow it. Among them are Seti, which is VS Code's default, and File Icons. The popup tells you when you import one.

## Use your code font

The **Code fonts** tab changes the font of code on GitHub, with or without a theme: files, blame, diffs, code blocks, the code editor and the logs of GitHub Actions. Everything else keeps GitHub's fonts.

1. Choose **Add font…**. The page that opens lists the fixed-width fonts installed on your computer, each in its own font. Firefox does not tell extensions which fonts you have, so there the list only has well-known code fonts. Type the full name of any other.
2. Search for a font, or turn off **Only show fixed-width fonts** to see the others too. A font made for text instead of code makes columns uneven.
3. Click the font. It joins your list and is used right away.

<img src="images/popup-add-font.png" width="300" alt="The page for adding a font, with a list of installed fonts">

Two settings are available while one of your fonts is in use:

- **Use for inline `code`** also uses the font for code within sentences, such as in comments and titles.
- **Ligatures (e.g. != becomes ≠)** draws combinations such as `!=` as one symbol. The popup says if the font has none. VS Code leaves them off unless you change its settings. Logs never have them, so that they show exactly what was printed.

The code sample below the settings shows the result in your theme's colors.

The first font in the list is the one GitHub uses on your computer, marked **GitHub default**. Click it to go back. The **×** button only takes a font off the list, and leaves it installed.

Only installed fonts can be used, so a font has to be installed on every computer you use it on.

If a font has no effect on GitHub in Firefox, look at **Enhanced Tracking Protection** under `about:preferences#privacy`. **Strict** hides the fonts you installed from websites, while **Standard** does not.

## Use the popup with the keyboard

| Key | What it does |
|---|---|
| **Tab** and **Shift+Tab** | Go to the next or previous part of the popup. Each list is one stop, at the item in use. |
| **←** and **→** on a tab | Switch between Themes, File icons and Code fonts |
| **↑** and **↓** in a list | Go to the previous or next item, without choosing it |
| **Home** and **End** in a list | Go to the first or last item |
| **Enter** or **Space** | Choose the item, or press the button |
| **→** on an item | Go to its **×** button for removing it. **←** goes back. |

## What to expect

- **Syntax colors are close, not identical.** GitHub sorts code into about 20 colored categories, while VS Code themes can have hundreds of rules. For example, GitHub does not distinguish numbers from many method names.
- **Faint interface text is strengthened.** GitHub has far more secondary text than VS Code, such as dates and commit messages. Where that text, a link, a status or a label is hard to read, hubcoat adjusts its color or the color behind it just enough. Code and the page's main text always keep the theme's exact colors.
- **Main buttons and the contribution graph use the theme's green.** Statuses use its green, red, and purple or magenta, so that they keep their meaning.
- **GitHub's themes for color blindness still count.** If you have chosen one in GitHub's appearance settings, the theme's blue stands for green, and its orange for red where red is hard to see.
- **Logs of GitHub Actions use the theme's terminal colors.** Text that would be hard to read is strengthened, as in VS Code's terminal. On a colored background it is black or white.
- **Issue labels keep their own colors,** because each repository chooses them.
- **Strongly colored borders are toned down,** because GitHub draws many more borders than VS Code.
- **Some icons stay GitHub's,** such as those of submodules and of links to other files.
- **A few file icons can differ from VS Code.** There, other extensions can add languages, and your settings can change which file belongs to which language.
- **Use one extension for icons.** If another one also changes GitHub's file icons, turn one of them off.
- **Unusable values are skipped.** The popup shows a warning sign when a theme contains some. Point at it to read more.
- **Firefox can turn off access to GitHub.** If GitHub keeps its own look, open `about:addons`, select hubcoat, and allow `github.com` and `gist.github.com` under **Permissions and data**.
- **Only `github.com` and `gist.github.com` are themed,** and only their signed-in pages are fully covered. GitHub Enterprise addresses and gists shown on other websites are not.

## What hubcoat stores

All of this stays in your browser:

- the themes and icon packs you import, and the names of the fonts you add
- which themes, icon pack, font and settings are in use
- whether your GitHub is light or dark, so that the popup can match it

It asks the browser for the names of your installed fonts only to list them when you add one. In Firefox, it checks for certain fonts by name instead.

## Update hubcoat

1. Get the latest version with `git pull`, then run `npm ci` and `npm run build`.
2. Open `edge://extensions` and choose **Reload** on hubcoat's card. In Firefox, do the same under `about:debugging#/runtime/this-firefox`.
3. Reload any open GitHub tabs.

## Keep hubcoat in Firefox

When Firefox closes, it removes an extension that was loaded temporarily. Your themes and settings are still there once you load it again. There are two ways to keep it:

- **Have Mozilla sign it.** This works in every Firefox. You need a free [Mozilla account](https://addons.mozilla.org/developers/), and it uploads the extension to Mozilla. Pack the contents of `dist-firefox` into a `.zip` file, submit it, and choose to distribute it **on your own**, so that it is not listed publicly. Then open the signed file you get back in Firefox. Every update needs a new version number and a new signature.
- **Use an edition that allows unsigned extensions:** Firefox Developer Edition, Nightly or ESR. Set `xpinstall.signatures.required` to `false` in `about:config`, pack the contents of `dist-firefox` into a `.zip` file, and choose **Install Add-on From File…** in the menu of `about:addons`.

## Use it on a computer without Node.js

Build hubcoat on another computer and copy the `dist` folder over, or `dist-firefox` for Firefox. Then add it to the browser as described under [Install](../README.md#install). To update it, replace the folder's contents and continue with step 2 above.
