import { importFile } from "../../src/theme/import";
import { expect, test } from "./extension";
import { iconFile, svg } from "../unit/helpers";
import { background, fakeGitHub, fixtureFile, themes } from "./github";

function rgb(hex: string): string {
  return `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
}

for (const name of ["catppuccin", "dracula"] as const) {
  test(`every theme in the ${name} package reaches GitHub`, async ({ context, popup }) => {
    const { imported } = await importFile(new File([fixtureFile(name).buffer], `${name}.vsix`));
    await fakeGitHub(context);
    const page = await context.newPage();
    await page.goto("https://github.com/");
    await popup.bringToFront();
    await popup.locator("#file").setInputFiles(fixtureFile(name));

    for (const { theme } of imported) {
      await themes(popup).filter({ has: popup.getByText(theme.name, { exact: true }) }).click();
      // Waits for both, because two themes can have the same background.
      const text = () => page.locator("body").evaluate((body) => getComputedStyle(body).color);
      await expect.poll(async () => [await background(page), await text()], theme.name)
        .toEqual([rgb(theme.colors["editor.background"]!), rgb(theme.colors["editor.foreground"]!)]);
    }
  });
}

test("a page opened after choosing an icon pack gets a newer version of that pack", async ({ context, popup }) => {
  const choosePack = async (color: string) => popup.locator("#file").setInputFiles({
    name: "pack.vsix", mimeType: "application/octet-stream",
    buffer: Buffer.from(await iconFile({ iconDefinitions: { a: { iconPath: "a.svg" } }, file: "a" }, { "icons/a.svg": svg(`<path fill="${color}" />`) }).arrayBuffer()),
  });
  await choosePack("red");
  await popup.getByRole("button", { name: "Mine", exact: true }).click();
  await expect.poll(() => popup.evaluate(async () => (await chrome.storage.local.get<{ iconPackId: string }>("iconPackId")).iconPackId)).toBeTruthy();
  await fakeGitHub(context, "light", {
    body: '<table><tr><td><svg class="octicon octicon-file"></svg><a href="/owner/repo/blob/main/index.ts">index.ts</a></td></tr></table>',
  });
  const page = await context.newPage();
  await page.goto("https://github.com/");
  const icon = page.locator("table svg");
  await expect(icon).toHaveCSS("background-image", /red/);
  await popup.bringToFront();
  await choosePack("blue");
  await expect(icon).toHaveCSS("background-image", /blue/);
});
