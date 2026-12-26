import type { Page } from "@playwright/test";
import { expect, openPopup, test } from "./extension";
import { expectInUse, fixtureFile, status, tab, theme, themes } from "./github";

const changedFiles = (popup: Page) => popup.getByRole("checkbox", { name: "Use in pull requests and commits" });
const packs = (popup: Page) => popup.locator("#icon-packs .use:not(#github-icons)");

test("changes made at the same time in two open copies are both kept", async ({ context, popup }) => {
  const other = await context.newPage();
  await openPopup(other);
  for (const copy of [popup, other]) {
    await copy.evaluate(() => {
      const save = chrome.storage.local.set.bind(chrome.storage.local);
      chrome.storage.local.set = async (items: object) => {
        await new Promise((done) => setTimeout(done, 500));
        await save(items);
      };
    });
  }
  await Promise.all([
    popup.locator("#file").setInputFiles(fixtureFile("dracula")),
    other.locator("#file").setInputFiles(fixtureFile("material-icons")),
  ]);
  for (const copy of [popup, other]) {
    await expect(themes(copy)).toHaveCount(2);
    await expect(packs(copy)).toHaveCount(1);
  }
  const { themes: savedThemes, iconPacks } = await popup.evaluate(async () =>
    (await chrome.storage.local.get<{ state: { themes: object[]; iconPacks: object[] } }>("state")).state);
  expect([savedThemes.length, iconPacks.length]).toEqual([2, 1]);
});

test("a change shows in every open copy, which keeps its tab, focus and warning", async ({ context, popup }) => {
  const other = await context.newPage();
  await openPopup(other);
  await tab(other, "File icons").click();
  await other.locator("#file").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{") });
  await expect(status(other)).not.toBeEmpty();
  const warning = await status(other).textContent();
  await other.locator("#github-icons").focus();

  await popup.locator("#file").setInputFiles(fixtureFile("dracula"));
  await expect(themes(popup)).toHaveCount(2);
  await theme(popup, "Dracula Theme Soft").click();
  await popup.locator("#file").setInputFiles(fixtureFile("material-icons"));
  await expect(packs(popup)).toHaveCount(1);
  await packs(popup).click();
  await changedFiles(popup).uncheck();

  await expect(packs(other)).toHaveAttribute("aria-current", "true");
  await expect(changedFiles(other)).not.toBeChecked();
  await expect(tab(other, "File icons")).toHaveAttribute("aria-selected", "true");
  await expect(other.locator("#github-icons")).toBeFocused();
  await expect(status(other)).toHaveText(warning!);
  await tab(other, "Themes").click();
  await expectInUse(theme(other, "Dracula Theme Soft"));
});
