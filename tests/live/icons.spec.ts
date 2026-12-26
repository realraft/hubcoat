import type { Page } from "@playwright/test";
import { pictureFor } from "../../src/file-icons/match";
import { pictureUrl } from "../../src/file-icons/picture";
import { CHANGED_FILE_ICONS, FILE_ICON_SELECTOR } from "../../src/theme/github";
import { expect, test } from "../browser/extension";
import { fixtureFile } from "../browser/github";
import { fixturePack } from "../unit/helpers";
import { PAGES } from "./pages";

const PACKS = [["catppuccin-icons", "Catppuccin Latte"], ["material-icons", "Material Icon Theme"]] as const;

/** Files and folders that are on these pages. */
const ITEMS = {
  repository: { files: ["README.md", "go.mod", "LICENSE", "Makefile"], folders: [".github", "docs", "test"] },
  file: { files: ["main.go", "main_test.go"], folders: [".github", "cmd", "docs"] },
  diff: { files: ["verify.go", "auth_check.go"], folders: ["pkg", "cmdutil"] },
  commit: { files: ["verify.go", "auth_check.go"], folders: ["pkg", "cmdutil"] },
  // Has files that were added, changed and removed.
  changes: { files: ["terminal.mjs", "snapshot.go", "main.go"], folders: ["scripts", "internal"] },
};
const CHANGED_FILES = `svg:is(${Object.keys(CHANGED_FILE_ICONS).map((name) => `.${name}`).join()})`;

/** What each icon looks like, with the text of its row. */
const icons = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.map((icon) => {
  const row = icon.closest("[role=treeitem], [role=option], tr");
  const own = row?.getAttribute("role") === "treeitem" ? row.firstElementChild : icon.parentElement;
  return {
    name: (own?.textContent ?? "").replaceAll("\u200b", "").trim(),
    listed: Boolean(row),
    folder: icon.classList.contains("octicon-file-directory-fill") || icon.classList.contains("octicon-file-directory-open-fill"),
    open: icon.classList.contains("octicon-file-directory-open-fill"),
    picture: /^url\("(.*)"\)$/.exec(getComputedStyle(icon).backgroundImage)?.[1],
    original: [...icon.children].some((child) => getComputedStyle(child).display !== "none"),
    changed: icon.hasAttribute("data-hubcoat-icon"),
  };
}));

for (const [fixture, label] of PACKS) {
  for (const [name, items] of Object.entries(ITEMS)) {
    test(`${label}: ${name}`, async ({ context, popup }) => {
      const pack = await fixturePack(fixture, label);
      await popup.locator("#file").setInputFiles(fixtureFile(fixture));
      const choice = popup.locator("#icon-packs").getByRole("button", { name: label, exact: true });
      await choice.click();
      await expect(choice).toHaveAttribute("aria-current", "true");

      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: "light" });
      await page.setViewportSize({ width: 1400, height: 1000 });
      expect((await page.goto(PAGES[name as keyof typeof ITEMS], { waitUntil: "load" }))?.status()).toBe(200);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `live-check/icons-${fixture}-${name}.png` });

      const replaced = (await icons(page, FILE_ICON_SELECTOR)).filter(({ listed }) => listed);
      expect(replaced.length).toBeGreaterThan(0);
      expect.soft(replaced.filter(({ picture, original }) => !picture || original), "files and folders without the pack's icon").toEqual([]);

      for (const [folder, paths] of [[false, items.files], [true, items.folders]] as const) {
        for (const path of paths) {
          const found = replaced.filter((icon) => icon.folder === folder && (icon.name === path || icon.name.endsWith(`/${path}`)));
          expect.soft(found.length, `${path} is on the page`).toBeGreaterThan(0);
          for (const { open, picture } of found) {
            const expected = pictureUrl(pack.pictures[pictureFor(pack, { path, folder, open }, true)!]!);
            expect.soft(picture === expected, `${path} has its own icon`).toBe(true);
          }
        }
      }

      const signs = () => page.locator(CHANGED_FILES).evaluateAll((all) => all.filter((icon) => icon.closest("[role=treeitem]")).map((icon) => {
        const kind = icon.classList[1]!;
        const sign = (element: Element) => {
          const { content, maskImage, backgroundColor } = getComputedStyle(element, "::after");
          return content !== "none" && maskImage.startsWith("url") && backgroundColor !== "rgba(0, 0, 0, 0)" ? backgroundColor : null;
        };
        const boxes = [icon.parentElement!, icon.parentElement!.parentElement!];
        return { kind, beside: sign(boxes[0]!), end: sign(boxes[1]!), flex: boxes.every((box) => getComputedStyle(box).display === "flex") };
      }));
      const beside = await signs();
      expect(new Set(beside.map(({ kind }) => kind)).size).toBe({ commit: 1, changes: 3 }[name as string] ?? 0);
      expect.soft(beside.filter((sign) => !sign.beside || sign.end || !sign.flex), "changed files without a sign beside the icon").toEqual([]);
      expect(new Set(beside.map((sign) => sign.beside)).size, "each kind has its own color").toBe(new Set(beside.map(({ kind }) => kind)).size);
      if (beside.length > 0) {
        await popup.getByRole("checkbox", { name: /end of the row/ }).check();
        await expect.poll(async () => (await signs()).filter((sign) => sign.beside || !sign.end), "changed files without a sign at the end of the row").toEqual([]);
        await popup.getByRole("checkbox", { name: /pull requests/ }).uncheck();
        await expect.poll(async () => (await icons(page, CHANGED_FILES)).filter(({ changed, original }) => changed || !original), "changed files that do not get GitHub's icon back").toEqual([]);
      }

      if (name === "diff") {
        await popup.getByRole("checkbox", { name: /pull requests/ }).uncheck();
        const changed = () => icons(page, "[role=treeitem] svg.octicon-file");
        expect((await changed()).length).toBeGreaterThan(0);
        await expect.poll(async () => (await changed()).filter(({ changed, original }) => changed || !original), "changed files on the older page that do not get GitHub's icon back").toEqual([]);
      }

      const others = await icons(page, `svg.octicon:not(${FILE_ICON_SELECTOR})`);
      expect(others.length).toBeGreaterThan(0);
      expect.soft(others.filter(({ changed, original }) => changed || !original), "other icons that changed").toEqual([]);
    });
  }
}
