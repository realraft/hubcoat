# Contributing to hubcoat

Thank you for helping. Bug reports, ideas and pull requests are all welcome.

## Report a bug

[Open an issue](https://github.com/realraft/hubcoat/issues/new/choose) and choose **Bug report**. The theme or icon pack you use and a link to a public page that shows the problem help the most.

GitHub changes its pages often, so a part of a page that suddenly loses its colors is worth reporting too.

If you have found a security problem, please [report it privately](SECURITY.md) instead.

## Suggest an idea

Open an issue and choose **Idea**. Please do this before you build a larger change, so that you do not spend time on something that does not fit.

hubcoat stays small on purpose. Talk about it in an issue first if your change needs:

- another permission, or access to another website
- a network request
- another package that becomes part of the extension
- a new setting

## Make a change

1. Fork the repository and create a branch from `main`.
2. Set up the project as described in [Development](docs/DEVELOPMENT.md), which also lists the commands and explains where to find things.
3. Make your change, with a test that fails without it.
4. Run `npm run typecheck`, `npm test` and `npm run test:browser`. Also run `npm run test:firefox` if it affects the popup or Firefox, and `npm run check:live` if it affects GitHub's pages.
5. Open a pull request.

Some things to keep in mind:

- **One topic for each pull request.** Small ones are easier to review.
- **Themes, icon packs and fonts need a free license,** also in tests and pictures. Please do not add files from proprietary ones.
- **The popup has to work with a keyboard and a screen reader.** The browser tests check some of this.
- **Update the documents** if your change makes [README.md](README.md) or the [guide](docs/GUIDE.md) wrong. You do not have to retake the screenshots.
- **The name is hubcoat,** in lowercase, also at the start of a sentence.

## What happens next

The same tests run on GitHub, once the maintainer has looked at your changes and started them. [realraft](https://github.com/realraft) reviews every pull request and decides what is merged. hubcoat is made in spare time, so an answer can take a while.

By contributing, you agree that your work is published under the project's license, [GPL 3.0](LICENSE).
