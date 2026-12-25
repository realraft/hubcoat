<h1 align="center">
  <img src="docs/images/banner.png" width="640" alt="hubcoat">
</h1>

<p align="center">
  <strong>Give GitHub a fresh coat.</strong><br>
  Your IDE's color theme and code font, on github.com.
</p>

<p align="center">
  <a href="#what-it-does">Features</a> ·
  <a href="#see-the-difference">Screenshots</a> ·
  <a href="#install">Install</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="docs/GUIDE.md">Guide</a> ·
  <a href="docs/DEVELOPMENT.md">Development</a>
</p>

<p align="center">
  <a href="https://github.com/realraft/hubcoat/actions/workflows/checks.yml"><img src="https://github.com/realraft/hubcoat/actions/workflows/checks.yml/badge.svg?branch=main" alt="Status of the checks"></a>
  <a href="#install"><img src="https://img.shields.io/badge/Edge%20%26%20Chromium-123%2B-1f2a44" alt="Edge and Chromium 123 or later"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-1f2a44" alt="License: GPL 3.0"></a>
</p>

<p align="center">
  <img src="docs/images/popup-themes.png" width="270" alt="The Themes tab, with a color preview beside each theme and Catppuccin Mocha in use">
  <img src="docs/images/popup-fonts.png" width="270" alt="The Code fonts tab, with Cascadia Code in use and a sample of code below">
  <img src="docs/images/popup-add-font.png" width="270" alt="The page for adding a font, with a list of installed fonts">
</p>

**hubcoat** is a browser extension that makes GitHub look like your editor. Import a VS Code theme, and the whole page takes on its colors. Add your code font, and GitHub shows code in it.

## What it does

- **Uses your VS Code themes.** Import a `.vsix` package or a `.json` theme file, light or dark.
- **Themes the whole page.** Menus, side bars, buttons, statuses, diffs and code all get the theme's colors.
- **Shows code in your font.** Pick any font installed on your computer, with or without a theme. Ligatures and inline code are optional.
- **Switches in one click.** Each theme has a small color preview, and open GitHub tabs change without a reload.
- **Respects color blindness settings.** If you use one of GitHub's themes for color blindness, added and removed lines stay easy to tell apart.

## See the difference

The same file in GitHub's own dark theme and in three VS Code themes, each with a different code font.

**GitHub's own dark theme**

![A TypeScript file on GitHub in GitHub's own dark colors and font](docs/images/file-github-dark.png)

**Catppuccin Mocha** with GitHub's own font

![The same file in the colors of Catppuccin Mocha](docs/images/file-catppuccin-mocha.png)

**Catppuccin Latte** with Cascadia Code and ligatures

![The same file in the colors of Catppuccin Latte, where ===, !== and => are each drawn as one symbol](docs/images/file-catppuccin-latte.png)

![The main page of the vscode repository in the colors of Catppuccin Latte](docs/images/repository-catppuccin-latte.png)

**Dracula** with Hack Nerd Font Mono

![The same file in the colors of Dracula and in Hack Nerd Font Mono](docs/images/file-dracula.png)

![The main page of the vscode repository in the colors of Dracula](docs/images/repository-dracula.png)

## Install

**hubcoat** works in Microsoft Edge and other Chromium browsers, version 123 or later. It is not in an extension store, so you build it once with [Node.js](https://nodejs.org) 22 or later:

```sh
git clone https://github.com/realraft/hubcoat.git
cd hubcoat
npm ci
npm run build
```

Then add it to your browser:

1. Open `edge://extensions`, or `chrome://extensions` in other browsers.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the new `dist` folder.

The browser loads the extension from that folder each time it starts, so keep it where it is. The guide explains how to [update hubcoat](docs/GUIDE.md#update-hubcoat) and how to [use it on a computer without Node.js](docs/GUIDE.md#use-it-on-a-computer-without-nodejs).

## Get started

1. In VS Code, open the **Extensions** view, right-click a theme and choose **Download VSIX**.
2. Select the hubcoat icon in your browser's toolbar. If it is hidden, look under the **Extensions** button.
3. Choose **Import theme…** and select the file.

The first theme you import is applied right away. The [guide](docs/GUIDE.md) covers other places to get themes, using your code font, and what to expect.

## Privacy

- Your themes, fonts and settings stay in your browser.
- hubcoat makes no network requests and never runs code from a theme package.
- It can only access `https://github.com/`.

The guide lists [everything it stores](docs/GUIDE.md#what-hubcoat-stores).

## Documentation

- [Guide](docs/GUIDE.md): themes, code fonts, updating and what to expect
- [Development](docs/DEVELOPMENT.md): commands, tests and automatic checks

## Credits

Created by [realraft](https://github.com/realraft) and built with [Claude Code](https://claude.com/claude-code), using Claude Opus 5.6 by Anthropic.

The screenshots show the themes [Catppuccin](https://github.com/catppuccin/vscode) and [Dracula](https://github.com/dracula/visual-studio-code) on the pages of [VS Code](https://github.com/microsoft/vscode). All three projects are MIT licensed.

## License

[GPL 3.0](LICENSE)
