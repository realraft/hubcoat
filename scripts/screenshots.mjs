// Takes the screenshots in docs/images from the built extension. Run it with `npm run screenshots`.
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const images = `${root}docs/images`;

/** Shown in the pictures, so both have to be installed. */
const FONTS = ["Hack Nerd Font Mono", "Cascadia Code"];

const REPOSITORY = "https://github.com/microsoft/vscode";

/** A fixed version of a file, from a line where many kinds of code and ligatures follow each other. */
const FILE = `${REPOSITORY}/blob/99a3a61ca15f75b41260dbe238204d6b0e458549/extensions/ipynb/src/helper.ts`;
const FIRST_LINE = 8;

/** A commit with several kinds of files, and the line of its diff that the picture starts at. */
const COMMIT = `${REPOSITORY}/commit/f4754edf3af1bc27d4a48bd637c0fe91c44138e7`;
const COMMIT_FILE = "extensions/markdown-math/notebook/katex.ts";
const COMMIT_LINE = "const katexOptions = {";

/** The last successful run of the checks before a merge. GitHub deletes old runs, and only shows logs to who is signed in. */
const RUNS = "https://api.github.com/repos/microsoft/vscode/actions/workflows/pr.yml/runs?status=success&event=merge_group&per_page=1";

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  viewport: { width: 1120, height: 700 },
  deviceScaleFactor: 1.5,
  colorScheme: "dark",
  ignoreDefaultArgs: ["--hide-scrollbars"],
  args: [`--disable-extensions-except=${root}dist`, `--load-extension=${root}dist`],
});

context.setDefaultTimeout(15_000);

try {
  const file = await context.newPage();
  await file.goto(FILE);
  await file.locator(`#LC${FIRST_LINE}`).waitFor();
  await file.waitForTimeout(2000);
  // The bar above the code stays in place while the page scrolls below it.
  await file.locator(`#LC${FIRST_LINE}`).evaluate((line) => window.scrollBy(0, line.getBoundingClientRect().top - 91));

  // The tree starts at the folder that the file is in, so that the picture has icons of folders and files.
  await file.locator('[id="extensions/ipynb-item"]').evaluate((folder) => folder.scrollIntoView({ block: "start", container: "nearest" }));

  const repository = await context.newPage();
  await repository.goto(REPOSITORY);
  await repository.waitForTimeout(2000);
  // Leaves out the menu that GitHub only shows to visitors who are not signed in.
  await repository.locator("main").evaluate((main) => window.scrollBy(0, main.getBoundingClientRect().top + 1));

  const commit = await context.newPage();
  await commit.goto(`${COMMIT}#diff-${createHash("sha256").update(COMMIT_FILE).digest("hex")}`);
  const line = commit.locator("tr", { hasText: COMMIT_LINE });
  await line.waitFor();
  await commit.waitForTimeout(2000);
  // Below the two bars that stay in place while the page scrolls.
  await line.evaluate((row) => window.scrollBy(0, row.getBoundingClientRect().top - 112));

  const [run] = (await (await fetch(RUNS)).json()).workflow_runs;
  const actions = await context.newPage();
  await actions.goto(`${run.html_url}/workflow`);
  await actions.getByText("Workflow file for this run").waitFor();
  await actions.waitForTimeout(2000);
  await actions.locator("main").evaluate((main) => window.scrollBy(0, main.getBoundingClientRect().top + 1));

  const popup = await context.newPage();
  // Fixed by the "key" in the manifest.
  await popup.goto("chrome-extension://ldjcbohekfndokobnamhmpmefkbiahmn/popup.html");

  const takePage = async (page, name, width, height) => {
    await page.bringToFront();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${images}/${name}.png`, clip: { x: 0, y: 0, width, height } });
  };
  const takeFile = (theme) => takePage(file, `file-${theme}`, 920, 460);
  const takeRepository = (theme) => takePage(repository, `repository-${theme}`, 1120, 640);
  const takePopup = async (name) => {
    await popup.bringToFront();
    await popup.mouse.move(0, 0);
    await popup.waitForTimeout(500);
    await popup.locator("main").screenshot({ path: `${images}/${name}.png` });
  };
  const openTab = (name) => popup.getByRole("tab", { name }).click();
  const useTheme = async (name) => {
    await openTab("Themes");
    await popup.locator("#themes").getByRole("button", { name }).first().click();
    // The list is drawn again once this is saved, and a click at that moment would be lost.
    await popup.waitForTimeout(300);
  };
  const useIcons = async (name) => {
    await openTab("File icons");
    await popup.locator("#icon-packs").getByRole("button", { name }).first().click();
  };

  for (const [fixture, list, last] of [
    ["catppuccin", "#themes", "Catppuccin Mocha"],
    ["dracula", "#themes", "Dracula Theme Soft"],
    ["catppuccin-icons", "#icon-packs", "Catppuccin Mocha"],
    ["material-icons", "#icon-packs", "Material Icon Theme"],
  ]) {
    await popup.setInputFiles("#file", `${root}tests/fixtures/${fixture}.vsix`);
    await popup.locator(list).getByText(last).waitFor();
  }
  // With GitHub's own font.
  await useIcons("Catppuccin Mocha");
  for (const name of ["Catppuccin Latte", "Catppuccin Mocha"]) await useTheme(name);
  // Shows the sun and the moon beside the two themes. Turned off again, the one for dark mode stays.
  await popup.emulateMedia({ colorScheme: "dark" });
  await popup.locator("#follow-system").check();
  await takePopup("popup-themes");
  await popup.locator("#follow-system").uncheck();
  await takeFile("catppuccin-mocha");
  await takeRepository("catppuccin-mocha");

  await openTab("Code fonts");
  for (const font of FONTS) {
    await popup.locator("#add-font").click();
    // The list fills up while the browser measures the fonts.
    const choice = popup.locator("#installed").getByText(font, { exact: true });
    await choice.waitFor().catch(() => {
      throw new Error(`Install the font "${font}" to take the screenshots.`);
    });
    await choice.click();
  }
  // The font added last is in use.
  await popup.locator("#ligatures").check();

  await useIcons("Catppuccin Latte");
  await useTheme("Catppuccin Latte");
  await openTab("Code fonts");
  await takePopup("popup-fonts");
  await takePage(commit, "commit-catppuccin-latte", 1120, 640);
  await takeRepository("catppuccin-latte");

  await useTheme("Dracula Theme");
  await useIcons("Material Icon Theme");
  await takePopup("popup-icons");
  await openTab("Code fonts");
  await popup.locator("#fonts").getByText(FONTS[0], { exact: true }).click();
  await takePage(actions, "actions-dracula", 1120, 640);
  await takeRepository("dracula");
  await popup.locator("#add-font").click();
  // Without the fonts that were added above. Consolas is part of Windows.
  await popup.locator("#installed").getByText("Consolas", { exact: true }).waitFor();
  await takePopup("popup-add-font");
} finally {
  await context.close();
}

console.log("Took the screenshots in docs/images/");
