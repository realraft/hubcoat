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
    await popup.getByLabel("Import theme…").setInputFiles(fixtureFile(name));

    for (const [index, { theme }] of imported.entries()) {
      // Importing already turned the first one on, and another click would turn it off.
      if (index > 0) await themes(popup).nth(index).click();
      await expect.poll(() => background(page), theme.name).toBe(rgb(theme.colors["editor.background"]!));
      const text = await page.locator("body").evaluate((body) => getComputedStyle(body).color);
      expect(text, theme.name).toBe(rgb(theme.colors["editor.foreground"]!));
    }
  });
}
