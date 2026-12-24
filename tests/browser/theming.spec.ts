import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { expect, test } from "./extension";
import {
  appliedTheme, background, DRACULA_PAGE, fakeGitHub, GITHUB_DARK, GITHUB_LIGHT, LATTE_PAGE, rootStyle, setApplied,
} from "./github";

const latte = await appliedTheme("catppuccin", "Catppuccin Latte");
const dracula = await appliedTheme("dracula", "Dracula Theme");
const URL_ = "https://github.com/owner/repo";

type Frame = { visible: boolean; page: string };
const frames = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (window as unknown as { frames_: Frame[] }).frames_);

test("shows the theme from the first visible frame", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, dracula);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  await expect.poll(async () => (await frames(page)).length).toBeGreaterThan(10);
  const visible = (await frames(page)).filter((frame) => frame.visible);
  expect(visible.length).toBeGreaterThan(0);
  expect(visible.every((frame) => frame.page === "#282a36")).toBe(true);
});

test("shows GitHub's own colors when no theme is active", async ({ context }) => {
  await fakeGitHub(context);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => rootStyle(page, "visibility")).toBe("visible");
  expect(await background(page)).toBe(GITHUB_LIGHT);
});

test("a light theme covers a dark page and sections with their own mode, and can be undone", async ({ context, popup }) => {
  await fakeGitHub(context, "dark");
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  expect(await background(page, "section")).toBe(LATTE_PAGE);
  expect(await rootStyle(page, "color-scheme")).toBe("light");
  expect(await rootStyle(page, "--unmapped")).toBe("light");

  await setApplied(popup, null);
  await expect.poll(() => background(page)).toBe(GITHUB_DARK);
  expect(await rootStyle(page, "color-scheme")).toBe("dark");
  expect(await page.locator("html").getAttribute("data-color-mode")).toBe("dark");
  expect(await page.locator("html > style").count()).toBe(0);
});

test("keeps the theme when GitHub changes its mode, and restores the new mode", async ({ context, popup }) => {
  await fakeGitHub(context, "dark");
  await setApplied(popup, latte);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(LATTE_PAGE);
  const mode = () => page.locator("html").getAttribute("data-color-mode");

  await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "auto"));
  await expect.poll(mode).toBe("light");
  await setApplied(popup, null);
  await expect.poll(mode).toBe("auto");

  // The mode GitHub chooses can also be the one the theme already uses.
  await setApplied(popup, latte);
  await expect.poll(mode).toBe("light");
  await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "light"));
  await setApplied(popup, null);
  await expect.poll(() => background(page)).toBe(GITHUB_LIGHT);
  expect(await mode()).toBe("light");
});

test("stays applied when GitHub replaces the page's contents", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, dracula);
  const page = await context.newPage();
  await page.goto(URL_);
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);

  await page.evaluate(() => {
    const styles = document.head.querySelector("style")!.cloneNode(true);
    const head = document.createElement("head");
    head.append(styles);
    document.head.replaceWith(head);
    const body = document.createElement("body");
    body.textContent = "Pull requests";
    document.body.replaceWith(body);
    history.pushState({}, "", "/owner/repo/pulls");
  });
  await expect(page.locator("body")).toHaveText("Pull requests");
  expect(await background(page)).toBe(DRACULA_PAGE);

  await page.evaluate(() => document.querySelectorAll("html > style").forEach((style) => style.remove()));
  await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
});

test("updates every open tab without a reload", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, latte);
  const tabs = [await context.newPage(), await context.newPage()];
  for (const tab of tabs) {
    await tab.goto(URL_);
    await tab.evaluate(() => Object.assign(window, { notReloaded: true }));
  }
  for (const [applied, expected] of [[dracula, DRACULA_PAGE], [null, GITHUB_LIGHT], [latte, LATTE_PAGE]] as const) {
    await setApplied(popup, applied);
    for (const tab of tabs) await expect.poll(() => background(tab)).toBe(expected);
  }
  for (const tab of tabs) expect(await tab.evaluate(() => "notReloaded" in window)).toBe(true);
});

test("does nothing outside github.com", async ({ context, popup }) => {
  await fakeGitHub(context);
  await setApplied(popup, dracula);
  for (const url of ["https://example.com/", "https://gist.github.com/"]) {
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForTimeout(300);
    expect(await background(page)).toBe(GITHUB_LIGHT);
    expect(await page.locator("html > style").count()).toBe(0);
  }
});

test.describe("when the theme cannot be read normally", () => {
  /** Runs the page script with a stand-in for extension storage. */
  async function pageScript(read: string): Promise<string> {
    const { outputFiles } = await build({
      stdin: {
        contents: `import { startTheming } from "./src/content/theming";
          const start = () => startTheming(document.documentElement, { read: () => ${read}, onChange() {} });
          // Unlike a real content script, this one can run before the root element exists.
          if (document.documentElement) start();
          else new MutationObserver((_, observer) => { observer.disconnect(); start(); }).observe(document, { childList: true });`,
        resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
      },
      bundle: true,
      write: false,
      format: "iife",
    });
    return outputFiles[0]!.text;
  }

  test("a failed read still shows the page", async ({ context }) => {
    await fakeGitHub(context);
    const page = await context.newPage();
    const reported = page.waitForEvent("console", (message) => message.text().includes("could not read"));
    await page.addInitScript(await pageScript(`Promise.reject(new Error("unavailable"))`));
    await page.goto(URL_);
    await reported;
    await expect.poll(() => rootStyle(page, "visibility")).toBe("visible");
    expect(await background(page)).toBe(GITHUB_LIGHT);
  });

  test("a slow read shows the page first and the theme when it arrives", async ({ context }) => {
    await fakeGitHub(context);
    const page = await context.newPage();
    const slow = `new Promise((resolve) => setTimeout(resolve, 1000, ${JSON.stringify(dracula)}))`;
    await page.addInitScript(await pageScript(slow));
    await page.goto(URL_);
    await expect.poll(() => rootStyle(page, "visibility"), { timeout: 700 }).toBe("visible");
    expect(await background(page)).toBe(GITHUB_LIGHT);
    expect((await frames(page))[0]!.visible).toBe(false);
    await expect.poll(() => background(page)).toBe(DRACULA_PAGE);
  });
});
