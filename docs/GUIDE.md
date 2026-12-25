# Guide

- [Get a theme file](#get-a-theme-file)
- [Use a theme](#use-a-theme)
- [Use your code font](#use-your-code-font)
- [What to expect](#what-to-expect)
- [What hubcoat stores](#what-hubcoat-stores)
- [Update hubcoat](#update-hubcoat)
- [Use it on a computer without Node.js](#use-it-on-a-computer-without-nodejs)

## Get a theme file

You need the theme's `.vsix` package. A `.json` color theme file works too.

### From VS Code

This works for every theme in the Visual Studio Marketplace. The Marketplace website itself no longer offers the download.

1. In VS Code, open the **Extensions** view (`Ctrl+Shift+X`) and search for the theme.
2. Right-click it in the results and choose **Download VSIX**. You do not have to install it.
3. Choose a folder to save it in.

Microsoft describes this under [Common questions](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_common-questions) in its guide to extensions.

### From the theme's GitHub repository

Many themes attach the package to their releases. Look under **Assets** for a file that ends in `.vsix`, for example at [Catppuccin](https://github.com/catppuccin/vscode/releases) or [Dracula](https://github.com/dracula/visual-studio-code/releases).

## Use a theme

1. Select the hubcoat icon in the toolbar. If it is hidden, look under the **Extensions** button.
2. Choose **Import theme…** and select the file. If no theme is in use yet, the first one in the file is applied right away.
3. Click a theme in the list to use it. Open GitHub tabs change immediately.

**To go back to GitHub's colors,** click **Primer** at the top of the list. That is the name of GitHub's own design.

**To remove a theme,** choose its **×** button.

**To update a theme,** import its newer version. It replaces the old one.

Each theme's preview is like a tiny GitHub page. The menu bar is on top. Below it is the page color, with dots that are always in the same order:

1. Text
2. Links and folders
3. The merge button
4. Closed or deleted items

The popup uses the theme's colors too, and only strengthens text that would be hard to read.

## Use your code font

The **Code fonts** tab changes the font of code on GitHub, with or without a theme: files, blame, diffs, code blocks and the code editor. Everything else keeps GitHub's fonts.

1. Choose **Add font…**. The page that opens lists the fixed-width fonts installed on your computer, each in its own font.
2. Search for a font, or turn off **Only show fixed-width fonts** to see the others too. A font made for text instead of code makes columns uneven.
3. Click the font. It joins your list and is used right away.

Two settings are available while one of your fonts is in use:

- **Use for inline code** also uses the font for `code` within sentences and titles.
- **Ligatures** draws combinations such as `!=` as one symbol, if the font has them. VS Code leaves them off unless you change its settings.

The code sample below the settings shows the result in your theme's colors.

The first font in the list is the one GitHub uses on your computer, marked **GitHub default**. Click it to go back. The **×** button only takes a font off the list, and leaves it installed.

Only installed fonts can be used, so a font has to be installed on every computer you use it on.

## What to expect

- **Syntax colors are close, not identical.** GitHub sorts code into about 20 colored categories, while VS Code themes can have hundreds of rules. For example, GitHub does not distinguish numbers from many method names.
- **Main buttons use the theme's green.** Statuses use its green, red, and purple or magenta, so that they keep their meaning.
- **GitHub's themes for color blindness still count.** If you have chosen one in GitHub's appearance settings, the theme's blue stands for green, and its orange for red where red is hard to see.
- **Issue labels keep their own colors,** because each repository chooses them.
- **Strongly colored borders are toned down,** because GitHub draws many more borders than VS Code.
- **Unusable values are skipped.** The popup shows a warning sign when a theme contains some. Point at it to read more.
- **Only `github.com` is themed,** and only its signed-in pages are fully covered. `gist.github.com` and GitHub Enterprise addresses are not.

## What hubcoat stores

All of this stays in your browser:

- the themes you import and the names of the fonts you add
- which theme, font and font settings are in use
- whether your GitHub is light or dark, so that the popup can match it

It asks the browser for the names of your installed fonts only to list them when you add one.

## Update hubcoat

1. Get the latest version with `git pull`, then run `npm ci` and `npm run build`.
2. Open `edge://extensions` and choose **Reload** on hubcoat's card.
3. Open the hubcoat popup once, and reload any open GitHub tabs.

## Use it on a computer without Node.js

Build hubcoat on another computer and copy the `dist` folder over. Then add it to the browser as described under [Install](../README.md#install). To update it, replace the folder's contents and continue with step 2 above.
