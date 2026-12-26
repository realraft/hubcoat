import { importFile } from "../../src/theme/import";
import { expect, test } from "./extension";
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
