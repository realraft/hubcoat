<h1 align="center">
  <img src="docs/images/banner.png" width="640" alt="hubcoat">
</h1>

<p align="center">
  <strong>Give GitHub a fresh coat.</strong><br>
  Your IDE's color theme, file icons and code font, on github.com.
</p>

<p align="center">
  <a href="#what-it-does">Features</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#install">Install</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="docs/GUIDE.md">Guide</a> ·
  <a href="docs/DEVELOPMENT.md">Development</a>
</p>

<p align="center">
  <a href="https://github.com/realraft/hubcoat/actions/workflows/checks.yml"><img src="https://github.com/realraft/hubcoat/actions/workflows/checks.yml/badge.svg?branch=main" alt="Status of the checks"></a>
  <a href="#install"><img src="https://img.shields.io/badge/Edge%20%26%20Chromium-123%2B-1f2a44" alt="Edge and Chromium 123 or later"></a>
  <a href="#firefox"><img src="https://img.shields.io/badge/Firefox-140%2B-1f2a44" alt="Firefox 140 or later"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-1f2a44" alt="License: GPL 3.0"></a>
</p>

<p align="center">
  <img src="docs/images/popup-themes.png" width="270" alt="The Themes tab, with a color preview beside each theme, Catppuccin Mocha in use, a sun and a moon beside the themes for light and dark mode, and the setting for switching between them">
  <img src="docs/images/popup-icons.png" width="270" alt="The File icons tab, with Material Icon Theme in use, two settings, and a preview of files in a repository and in a pull request">
  <img src="docs/images/popup-fonts.png" width="270" alt="The Code fonts tab, with Cascadia Code in use and a sample of code below">
</p>

**hubcoat** is a browser extension that makes GitHub look like your editor. Import a VS Code theme, and the whole page takes on its colors. Add your file icons and your code font, and GitHub shows those too.

## What it does

- **Uses your VS Code themes.** Import a `.vsix` package or a `.json` theme file, light or dark.
- **Themes the whole page.** Menus, side bars, buttons, statuses, diffs and code all get the theme's colors. The logs of GitHub Actions use its terminal colors, and Gist is themed too.
- **Shows your file icons.** Import a VS Code icon pack, and files and folders get its icons, with or without a theme. That includes special icons for folders such as `docs` and `src`. In pull requests, a sign beside each icon says whether the file was added, changed or deleted.
- **Shows code in your font.** Pick any font installed on your computer, with or without a theme. Ligatures and inline code are optional.
- **Switches in one click.** Each theme has a small color preview, and open GitHub tabs change without a reload.
- **Follows light and dark mode.** If you like, one theme is used while your system is light and another while it is dark, as in VS Code.
- **Respects color blindness settings.** If you use one of GitHub's themes for color blindness, added and removed lines stay easy to tell apart.
- **Works without a mouse.** Everything in the popup can be reached with a [few keys](docs/GUIDE.md#use-the-popup-with-the-keyboard).

## Screenshots

The vscode repository in three VS Code themes, with different file icons and code fonts.

**Catppuccin Mocha** with its matching icons and GitHub's own font

![The main page of the vscode repository in the colors of Catppuccin Mocha, with an outlined icon for each kind of folder and file](docs/images/repository-catppuccin-mocha.png)

![A TypeScript file on GitHub in the colors of Catppuccin Mocha](docs/images/file-catppuccin-mocha.png)

**Catppuccin Latte** with its matching icons, and Cascadia Code with ligatures

![The main page of the vscode repository in the colors of Catppuccin Latte, with the same icons in darker colors](docs/images/repository-catppuccin-latte.png)

![A commit in the colors of Catppuccin Latte. Each changed file has its icon with a sign for added or changed, and in the code, ===, !== and => are each drawn as one symbol](docs/images/commit-catppuccin-latte.png)

**Dracula** with Material Icon Theme and Hack Nerd Font Mono

![The main page of the vscode repository in the colors of Dracula, with filled, colorful folder and file icons](docs/images/repository-dracula.png)

![A run of GitHub Actions in the colors of Dracula, with green signs for the jobs that succeeded and the workflow file in Hack Nerd Font Mono](docs/images/actions-dracula.png)

## Install

**hubcoat** works in Microsoft Edge and other Chromium browsers, version 123 or later, and in Firefox for desktop, version 140 or later. It is not in an extension store, so you build it once with [Node.js](https://nodejs.org) 22 or later:

```sh
git clone https://github.com/realraft/hubcoat.git
cd hubcoat
npm ci
npm run build
```

Then add it to your browser.

### Edge and other Chromium browsers

1. Open `edge://extensions`, or `chrome://extensions` in other browsers.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the new `dist` folder.

The browser loads the extension from that folder each time it starts, so keep it where it is.

### Firefox

Firefox removes the extension when it closes, because it only keeps those that Mozilla has signed. Your themes are still there once you load it again. The guide describes [two ways to keep it](docs/GUIDE.md#keep-hubcoat-in-firefox), which both take a few more steps.

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on…** and select `manifest.json` in the new `dist-firefox` folder.

The guide also explains how to [update hubcoat](docs/GUIDE.md#update-hubcoat) and how to [use it on a computer without Node.js](docs/GUIDE.md#use-it-on-a-computer-without-nodejs).

## Get started

1. In VS Code, open the **Extensions** view, right-click a theme and choose **Download VSIX**.
2. Select the hubcoat icon in your browser's toolbar. If it is hidden, look under the **Extensions** button.
3. Choose **Import theme…** and select the file. In Firefox, this opens a tab first, where you choose the button once more.
4. Click a theme in the list to use it.

Icon packs work the same way. The [guide](docs/GUIDE.md) covers other places to get themes, using file icons and your code font, and what to expect.

## Privacy

- Your themes, icon packs, fonts and settings stay in your browser.
- hubcoat makes no network requests and never runs code from a package you import.
- It can only access `https://github.com/` and `https://gist.github.com/`.

The guide lists [everything it stores](docs/GUIDE.md#what-hubcoat-stores).

## Documentation

- [Guide](docs/GUIDE.md): themes, file icons, code fonts, updating and what to expect
- [Development](docs/DEVELOPMENT.md): commands, tests and automatic checks

## Contributing

Bug reports, ideas and pull requests are welcome. [Open an issue](https://github.com/realraft/hubcoat/issues/new/choose) if something looks wrong or is missing, and read [Contributing](CONTRIBUTING.md) before you change the code. Please report security problems [privately](SECURITY.md).

## Credits

Created by [realraft](https://github.com/realraft) and built with [Claude Code](https://claude.com/claude-code), using Claude Opus 5.6 by Anthropic.

The screenshots show the themes [Catppuccin](https://github.com/catppuccin/vscode) and [Dracula](https://github.com/dracula/visual-studio-code) on the pages of [VS Code](https://github.com/microsoft/vscode), with the icons of [Catppuccin Icons](https://github.com/catppuccin/vscode-icons) and [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme). All five projects are MIT licensed.

hubcoat is an independent project. It is not affiliated with or endorsed by GitHub or Microsoft.

## License

[GPL 3.0](LICENSE)
