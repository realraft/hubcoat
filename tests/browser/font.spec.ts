import type { Page } from "@playwright/test";
import { expect, test } from "./extension";
import {
  appliedFont, appliedTheme, background, drawnFont, fakeGitHub, fixtureFile, GITHUB_DARK, HACK, LATTE_PAGE, provideHack,
  rootStyle, setApplied,
} from "./github";

const URL_ = "https://github.com/owner/repo";
const MISSING = "No Such Font 123";

/** The elements and classes of GitHub's pages, with GitHub's own rules for fixed-width text. */
const PAGE = `
  <style>
    :root { --fontStack-monospace: "Courier New", monospace; }
    body { font-family: Arial, sans-serif; }
    code, tt, samp, pre { font-family: var(--fontStack-monospace); }
    .react-code-text, .blob-num, .blob-code-inner, .commit-ref, .commit-tease-sha, .file-info, .file-editor-textarea {
      font-family: var(--fontStack-monospace); }
    .react-blob-print-hide, .text-mono { font-family: var(--fontStack-monospace) !important; }
    .cm-editor, .CodeMirror { font-family: monospace; }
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
  <div class="cm-editor" data-code>const a</div>
  <div class="CodeMirror" data-code>const a</div>
  <textarea class="file-editor-textarea" data-code>const a</textarea>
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
const fontsOf = (page: Page, kind: "code" | "inline" | "other") =>
  page.locator(`[data-${kind}]`).evaluateAll((elements) => [
    ...new Set(elements.map((element) => getComputedStyle(element).fontFamily.split(",")[0]!.replaceAll('"', ""))),
  ]);

const ligatures = (page: Page) =>
  page.locator("[data-code]").evaluateAll((elements) => [
    ...new Set(elements.map((element) => getComputedStyle(element).fontVariantLigatures)),
  ]);

async function openGitHub(popup: Page, mode?: string): Promise<Page> {
  const context = popup.context();
  await fakeGitHub(context, mode);
  const page = await context.newPage();
  await page.goto(URL_);
  await page.evaluate((html) => { document.body.innerHTML = html; }, PAGE);
  await provideHack(page);
  return page;
}

async function openFontTab(popup: Page): Promise<void> {
  await popup.bringToFront();
  await popup.getByRole("tab", { name: "Font" }).click();
}

const family = (popup: Page) => popup.getByRole("textbox", { name: "Code font" });
const inline = (popup: Page) => popup.getByRole("checkbox", { name: "Use for inline code" });
const ligatureBox = (popup: Page) => popup.getByRole("checkbox", { name: "Ligatures" });
const status = (popup: Page) => popup.getByRole("status");

async function enterFont(popup: Page, text: string): Promise<void> {
  await family(popup).fill(text);
  await family(popup).press("Enter");
}

test.describe("on GitHub", () => {
  test("only code uses the font", async ({ popup }) => {
    const page = await openGitHub(popup);
    const others = await fontsOf(page, "other");
    await setApplied(popup, appliedFont());
    await expect.poll(() => fontsOf(page, "code")).toEqual([HACK]);
    expect(await fontsOf(page, "inline")).toEqual(["Courier New"]);
    expect(await fontsOf(page, "other")).toEqual(others);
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
});

test.describe("in the popup", () => {
  test("a font can be set, changed and cleared without a theme", async ({ popup }) => {
    const page = await openGitHub(popup);
    await provideHack(popup);
    await openFontTab(popup);
    await expect(family(popup)).toHaveValue("");
    await expect(inline(popup)).toBeDisabled();
    await expect(ligatureBox(popup)).toBeDisabled();

    await enterFont(popup, HACK);
    await expect(status(popup)).toHaveText(`Code uses ${HACK}.`);
    await expect.poll(() => fontsOf(page, "code")).toEqual([HACK]);
    await expect(inline(popup)).not.toBeChecked();
    await expect(ligatureBox(popup)).not.toBeChecked();

    await inline(popup).check();
    await expect.poll(() => fontsOf(page, "inline")).toEqual([HACK]);
    await ligatureBox(popup).check();
    await expect.poll(() => ligatures(page)).toEqual(["normal"]);

    await enterFont(popup, "");
    await expect(status(popup)).toHaveText("Code uses GitHub’s own font.");
    await expect.poll(() => fontsOf(page, "code")).not.toContain(HACK);
    await expect(inline(popup)).toBeDisabled();

    // Leaving the field also saves it, and the other settings are as before.
    await family(popup).fill(HACK);
    await popup.keyboard.press("Tab");
    await expect(inline(popup)).toBeFocused();
    await expect.poll(() => fontsOf(page, "inline")).toEqual([HACK]);
    await expect(inline(popup)).toBeChecked();
    await expect(ligatureBox(popup)).toBeChecked();

    await popup.reload();
    await openFontTab(popup);
    await expect(family(popup)).toHaveValue(HACK);
    await expect(inline(popup)).toBeChecked();
    await expect(ligatureBox(popup)).toBeChecked();
  });

  test("turning theming off keeps the font", async ({ popup }) => {
    const page = await openGitHub(popup, "dark");
    await popup.bringToFront();
    await popup.getByLabel("Import theme…").setInputFiles(fixtureFile("catppuccin"));
    await popup.getByRole("radio", { name: "Latte" }).check();
    await openFontTab(popup);
    await enterFont(popup, HACK);
    await expect.poll(() => fontsOf(page, "code")).toEqual([HACK]);
    expect(await background(page)).toBe(LATTE_PAGE);

    await popup.getByRole("tab", { name: "Themes" }).click();
    await popup.getByRole("switch", { name: "Theme GitHub" }).uncheck();
    await expect.poll(() => background(page)).toBe(GITHUB_DARK);
    expect(await fontsOf(page, "code")).toEqual([HACK]);
  });

  test("says when no font is installed", async ({ popup }) => {
    await provideHack(popup);
    await openFontTab(popup);
    await enterFont(popup, MISSING);
    await expect(status(popup)).toContainText(`${MISSING} is not installed on this computer`);
    await enterFont(popup, `'${MISSING}', "Another Missing Font"`);
    await expect(status(popup)).toContainText("None of these fonts is installed");
    await enterFont(popup, `'${MISSING}', "${HACK}"`);
    await expect(status(popup)).toHaveText(`Code uses ${HACK}.`);
  });

  test("refuses text that is not a font name, and keeps the font before it", async ({ popup }) => {
    const page = await openGitHub(popup);
    await openFontTab(popup);
    await enterFont(popup, HACK);
    await expect.poll(() => fontsOf(page, "code")).toEqual([HACK]);

    await enterFont(popup, "Hack; } body { display: none");
    await expect(status(popup)).toContainText("cannot be used as a font name");
    await expect(family(popup)).toHaveAttribute("aria-invalid", "true");
    expect(await fontsOf(page, "code")).toEqual([HACK]);
    await popup.reload();
    await openFontTab(popup);
    await expect(family(popup)).toHaveValue(HACK);
  });

  test("says when a font cannot be saved, and shows the one still in use", async ({ popup }) => {
    await openFontTab(popup);
    await enterFont(popup, HACK);
    await expect(inline(popup)).toBeEnabled();
    await popup.evaluate(() => {
      chrome.storage.local.set = () => Promise.reject(new Error("Quota exceeded"));
    });
    await enterFont(popup, "Consolas");
    await expect(status(popup)).toContainText("could not be saved");
    await expect(family(popup)).toHaveValue(HACK);
  });

  test("tabs work with only the keyboard, and start on the themes", async ({ popup }) => {
    const tab = (name: string) => popup.getByRole("tab", { name });
    await expect(popup.getByRole("tabpanel", { name: "Themes" })).toBeVisible();
    await expect(popup.getByRole("tabpanel", { name: "Font" })).toBeHidden();

    await popup.keyboard.press("Tab");
    await popup.keyboard.press("ArrowRight");
    await expect(tab("Font")).toBeFocused();
    await expect(tab("Font")).toHaveAttribute("aria-selected", "true");
    await expect(popup.getByRole("tabpanel", { name: "Font" })).toBeVisible();
    await expect(popup.getByRole("tabpanel", { name: "Themes" })).toBeHidden();

    // The field is unavailable for the moment it takes to load the settings.
    await expect(family(popup)).toBeEnabled();
    await popup.keyboard.press("Tab");
    await expect(family(popup)).toBeFocused();
    await popup.keyboard.type(HACK);
    await popup.keyboard.press("Enter");
    await expect(status(popup)).toContainText(HACK);
    await popup.keyboard.press("Tab");
    await popup.keyboard.press("Space");
    await expect(inline(popup)).toBeChecked();
    await popup.keyboard.press("Tab");
    await popup.keyboard.press("Space");
    await expect(ligatureBox(popup)).toBeChecked();

    for (const [key, name] of [["ArrowLeft", "Themes"], ["End", "Font"], ["Home", "Themes"], ["ArrowLeft", "Font"]] as const) {
      await popup.locator("[role=tab][aria-selected=true]").focus();
      await popup.keyboard.press(key);
      await expect(tab(name)).toBeFocused();
    }
    await expect(status(popup)).toBeEmpty();
  });
});
