import type { Page } from "@playwright/test";
import { expect, test } from "./extension";
import {
  appliedFont, appliedTheme, background, CASCADIA, drawnFont, fakeGitHub, firstFonts, GITHUB_DARK, HACK, LATTE_PAGE, provideFont,
  rootStyle, setApplied,
} from "./github";

const URL_ = "https://github.com/owner/repo";

/** The elements and classes of GitHub's pages, with GitHub's own rules for fixed-width text. */
const PAGE = `
  <style>
    :root { --fontStack-monospace: "Courier New", monospace; }
    /* GitHub does this when signed in, and it turns ligatures off. */
    body { font-family: Arial, sans-serif; text-rendering: optimizeSpeed; }
    code, tt, samp, pre { font-family: var(--fontStack-monospace); }
    .react-code-text, .blob-num, .blob-code-inner, .commit-ref, .commit-tease-sha, .file-info, .file-editor-textarea {
      font-family: var(--fontStack-monospace); }
    .react-blob-print-hide, .text-mono { font-family: var(--fontStack-monospace) !important; }
    .newDiffLineNumber__zAip2k { font-family: var(--fontStack-monospace); }
    .cm-scroller, .CodeMirror { font-family: monospace; }
  </style>
  <textarea class="react-blob-print-hide" data-code>const a</textarea>
  <div class="react-line-number react-code-text" data-code>1</div>
  <div class="react-code-text react-file-line" data-code>const <span class="pl-k" data-code>a</span></div>
  <table><tr>
    <td class="blob-num" data-code>1</td>
    <td class="blob-code"><span class="blob-code-inner" data-code>const a</span></td>
  </tr><tr>
    <td class="diff-line-number"><code data-code>1</code></td>
    <td><code class="diff-text-cell hunk" data-code>@@ -1 +1 @@</code><code class="diff-text" data-code>const a</code></td>
  </tr></table>
  <table><tr>
    <td class="diffHunkCell__gY06Xn"><code class="diffHunkText__ekEQZU" data-code><div class="diffTextInner__YYVuoH" data-code>@@ -1 +1 @@</div></code></td>
  </tr><tr>
    <td class="focusableGridCell__2EfBCc newDiffLineNumber__zAip2k" data-code>1</td>
    <td><code class="diffText__zi7oZU syntaxHighlightedLine__EXaUlS" data-code><span class="diffTextMarker__-vA2jp" data-code>+</span>
      <div class="diffTextInner__YYVuoH" data-code>const <span class="pl-k" data-code>a</span></div></code>
      <div data-other>Comment on line R1</div></td>
  </tr></table>
  <div class="cm-editor" data-other><div class="cm-scroller" data-code>const a</div>
    <div class="cm-help-panel" data-other>Use <kbd data-other>Control + Shift + m</kbd></div></div>
  <div class="CodeMirror" data-code>const a</div>
  <textarea class="file-editor-textarea" data-code>const a</textarea>
  <div class="CheckStep-header" data-other>Run tests</div>
  <div class="js-checks-log-display-container text-mono"><div class="js-check-step-line CheckStep-line d-flex" id="log">
    <a class="CheckStep-line-number text-mono" data-log>1</a><span class="CheckStep-line-content" data-log><span class="ansifg-g" data-log>a !== b</span></span></div></div>
  <div class="markdown-body">
    <p data-other>Run <code id="inline" data-inline>npm test</code> after
      <a class="commit-link"><tt data-other>2d91040</tt></a></p>
    <pre data-code><code data-code>npm test</code></pre>
  </div>
  <h1 data-other>Fix <code data-inline>npm test</code></h1>
  <a class="Link--primary markdown-title" data-other>Fix <code data-inline>npm test</code></a>
  <h4><a class="titleLink__-u2mid" data-other>Fix <code data-inline>npm test</code></a></h4>
  <a class="commit-tease-sha" data-other>2d91040</a>
  <span class="commit-ref" data-other>main</span>
  <span class="text-mono" data-other>2d91040</span>
  <div class="file-info" data-other>src/index.ts</div>
  <code data-other>src/index.ts</code>
  <pre class="ws-pre-wrap" data-other>A commit's description</pre>
  <code data-other>Fix <a class="markdown-title"><code data-other>npm test</code></a> in a commit's title</code>`;

/** The first font of every marked element, without repeats. */
const fontsOf = async (page: Page, kind: "code" | "log" | "inline" | "other") => [...new Set(await firstFonts(page.locator(`[data-${kind}]`)))];

const ligatures = (page: Page, kind: "code" | "log" = "code") =>
  page.locator(`[data-${kind}]`).evaluateAll((elements) => [
    ...new Set(elements.map((element) => getComputedStyle(element).fontVariantLigatures)),
  ]);

async function openGitHub(popup: Page, mode?: string): Promise<Page> {
  const context = popup.context();
  await fakeGitHub(context, mode);
  const page = await context.newPage();
  await page.goto(URL_);
  await page.evaluate((html) => { document.body.innerHTML = html; }, PAGE);
  await provideFont(page);
  return page;
}

test.describe("on GitHub", () => {
  test("only code uses the font", async ({ popup }) => {
    const page = await openGitHub(popup);
    const others = await fontsOf(page, "other");
    await setApplied(popup, appliedFont());
    await expect.poll(() => fontsOf(page, "code")).toEqual([HACK]);
    expect(await fontsOf(page, "inline")).toEqual(["Courier New"]);
    expect(await fontsOf(page, "other")).toEqual(others);
    expect(await fontsOf(page, "log")).toEqual([HACK]);
    expect(await ligatures(page)).toEqual(["none"]);
    for (const selector of [".react-file-line", ".diff-line-number code", ".markdown-body pre code"]) {
      expect(await drawnFont(page, selector), selector).toBe(HACK);
    }
    expect(await drawnFont(page, "#inline")).not.toBe(HACK);
  });

  test("inline code and ligatures follow their settings, and hashes and commit titles never change", async ({ popup }) => {
    const page = await openGitHub(popup);
    const others = await fontsOf(page, "other");
    await setApplied(popup, appliedFont({ inline: true, ligatures: true }));
    await expect.poll(() => fontsOf(page, "inline")).toEqual([HACK]);
    expect(await fontsOf(page, "code")).toEqual([HACK]);
    expect(await fontsOf(page, "other")).toEqual(others);
    expect(await ligatures(page)).toEqual(["normal"]);
    expect(await fontsOf(page, "log")).toEqual([HACK]);
    expect(await ligatures(page, "log")).toEqual(["none"]);
    expect(await drawnFont(page, "#inline")).toBe(HACK);
  });

  test("a font alone keeps GitHub's colors, and survives a theme that comes and goes", async ({ popup }) => {
    const page = await openGitHub(popup, "dark");
    const mode = () => page.locator("html").getAttribute("data-color-mode");
    const latte = await appliedTheme("catppuccin", "Catppuccin Latte");

    await setApplied(popup, appliedFont());
    await expect.poll(() => fontsOf(page, "code")).toEqual([HACK]);
    expect([await background(page), await mode(), await rootStyle(page, "color-scheme")]).toEqual([GITHUB_DARK, "dark", "dark"]);

    await setApplied(popup, appliedFont({}, latte));
    await expect.poll(() => background(page)).toBe(LATTE_PAGE);
    expect([await mode(), await fontsOf(page, "code")]).toEqual(["light", [HACK]]);

    await setApplied(popup, appliedFont());
    await expect.poll(() => background(page)).toBe(GITHUB_DARK);
    expect([await mode(), await fontsOf(page, "code")]).toEqual(["dark", [HACK]]);

    // GitHub can change its mode while there is only a font.
    await page.evaluate(() => document.documentElement.setAttribute("data-color-mode", "auto"));
    await setApplied(popup, appliedFont({}, latte));
    await expect.poll(mode).toBe("light");
    await setApplied(popup, null);
    await expect.poll(mode).toBe("auto");
    expect(await fontsOf(page, "code")).not.toContain(HACK);
    expect(await page.locator("html > style").count()).toBe(0);
  });

  test("ligatures are only drawn when they are turned on", async ({ popup }) => {
    const page = await openGitHub(popup);
    await provideFont(page, CASCADIA);
    const line = page.locator(".react-file-line");
    await line.evaluate((element) => { element.textContent = "a != b => c"; });
    const drawing = async (settings: Parameters<typeof appliedFont>[0]) => {
      const applied = appliedFont({ family: CASCADIA, ...settings });
      await setApplied(popup, applied);
      await expect.poll(() => page.locator("html > style").textContent()).toBe(applied.css);
      return (await line.screenshot()).toString("base64");
    };
    const plain = await drawing({ ligatures: false });
    expect(await drawnFont(page, ".react-file-line")).toBe(CASCADIA);
    expect(await drawing({ ligatures: true })).not.toBe(plain);
    expect(await drawing({ ligatures: false })).toBe(plain);
  });
});
