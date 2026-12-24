# GitHub ThemeBridge

GitHub ThemeBridge is a Chromium Manifest V3 extension that adapts imported Visual Studio Code color themes for `github.com`. Theme files stay in the browser's local extension storage; package code is never executed.

## Install for development

1. Run `npm ci`.
2. Run `npm run build`.
3. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge, enable Developer mode, and choose **Load unpacked**.
4. Select this repository's `dist` folder.

The extension requests local storage and access to `https://github.com/*` only.

## Import and manage themes

Open the extension's options page from its card in the browser's extensions page. Choose a standalone VS Code color theme `.json` file or a `.vsix` extension package, then select **Import theme**. JSONC comments and trailing commas are accepted in theme JSON. For a VSIX, the extension reads `extension/package.json` and the theme files declared under `contributes.themes`; it does not run code from the package.

If a VSIX contains both usable and invalid theme contributions, usable themes are imported and the skipped contributions are reported. A package with no usable themes is rejected without saving any of its themes. Choose an imported theme from **Theme used on GitHub** to apply it. Use **Remove** to delete an imported theme; removing the active theme returns GitHub to its native styling.

Imported themes and the selected theme persist in local extension storage across browser restarts. They are not synced to a remote service.

## Development checks

- `npm run typecheck`
- `npm test`
- `npm run build`
