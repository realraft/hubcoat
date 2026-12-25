// Takes the screenshots in docs/images from the built extension. Run it with `npm run screenshots`.
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const images = `${root}docs/images`;

/** Shown in the pictures, so both have to be installed. */
const FONTS = ["Hack Nerd Font Mono", "Cascadia Code"];

/** A fixed version of a file, from a line where most functions have ligatures such as => and ===. */
const FILE = "https://github.com/sodiray/radash/blob/4cab1900d08e0997abc4f17aec3cbfe18958d766/src/typed.ts";
const FIRST_LINE = 19;
/** The first and last line of the part that is shown up close. */
const CLOSE_UP = [35, 41];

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
  const github = await context.newPage();
  await github.goto(FILE);
  await github.locator(`#LC${FIRST_LINE}`).waitFor();
  await github.waitForTimeout(2000);
  // The bar above the code stays in place while the page scrolls below it.
  await github.locator(`#LC${FIRST_LINE}`).evaluate((line) => window.scrollBy(0, line.getBoundingClientRect().top - 91));

  const popup = await context.newPage();
  // Fixed by the "key" in the manifest.
  await popup.goto("chrome-extension://ldjcbohekfndokobnamhmpmefkbiahmn/popup.html");

  const takeGitHub = async (name) => {
    await github.bringToFront();
    await github.waitForTimeout(500);
    await github.screenshot({ path: `${images}/${name}.png`, clip: { x: 0, y: 0, width: 840, height: 525 } });
  };
  const takeCode = async (name) => {
    await github.bringToFront();
    await github.waitForTimeout(500);
    const [first, last] = await Promise.all(CLOSE_UP.map((line) => github.locator(`#LC${line}`).boundingBox()));
    const clip = { x: first.x, y: first.y - 6, width: 430, height: last.y + last.height - first.y + 12 };
    await github.screenshot({ path: `${images}/${name}.png`, clip });
  };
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
  };

  await takeGitHub("github-dark");

  for (const fixture of ["catppuccin", "dracula"]) {
    await popup.setInputFiles("#file", `${root}tests/fixtures/${fixture}.vsix`);
    await popup.locator("#themes").getByText(fixture === "dracula" ? "Dracula Theme Soft" : "Catppuccin Mocha").waitFor();
  }
  await useTheme("Catppuccin Mocha");
  await takeCode("code-github-font");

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
  await popup.locator("#ligatures").check();

  await useTheme("Catppuccin Mocha");
  await takePopup("popup-themes");
  await takeGitHub("catppuccin-mocha");
  await takeCode("code-ligatures");

  await useTheme("Catppuccin Latte");
  await openTab("Code fonts");
  await takePopup("popup-fonts");
  await takeGitHub("catppuccin-latte");

  await useTheme("Dracula Theme");
  await takeGitHub("dracula");
  await openTab("Code fonts");
  await popup.locator("#add-font").click();
  await popup.locator("#installed").getByText(FONTS[0], { exact: true }).waitFor();
  await takePopup("popup-add-font");
} finally {
  await context.close();
}

console.log("Took the screenshots in docs/images/");
