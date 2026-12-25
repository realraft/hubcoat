# Working on hubcoat

## Keep the documents and pictures current

Before finishing a change, check whether it makes any of these wrong or incomplete, and update them in the same pull request:

| If the change affects | Update |
|---|---|
| How the popup or a themed GitHub page looks | The pictures: run `npm run screenshots`, then look at each one that changed |
| What the popup shows or which pages it has | Also the pictures' `alt` texts in `README.md`, and `scripts/screenshots.mjs` if it no longer shows the right things |
| Features, settings or limits | "What it does" in `README.md`, and `docs/GUIDE.md` |
| Permissions, stored data or network requests | "Privacy" in `README.md`, and "What hubcoat stores" in `docs/GUIDE.md` |
| Supported browsers, such as adding Firefox | The badge, "Install" and "Get started" in `README.md`, "Update hubcoat" in `docs/GUIDE.md`, and `docs/DEVELOPMENT.md` |
| How people get hubcoat, such as a browser store | "Install" in `README.md` with the store first and building second, "Update hubcoat" in `docs/GUIDE.md`, and the release steps in `docs/DEVELOPMENT.md` |
| Commands, tests or workflows | `docs/DEVELOPMENT.md` |

The description is in `package.json`, `src/manifest.json`, the top of `README.md` and the repository's bio on GitHub. Keep them consistent, and ask before changing the bio.

Add a new document only when there is enough real content for it. Link it from "Documentation" in `README.md`.

## Style

- Write the name as hubcoat, in lowercase, also at the start of a sentence.
- Only show or add themes with a free license, such as Catppuccin and Dracula.
