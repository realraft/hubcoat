import { expect, test } from "./extension";

test("the extension loads and its popup opens", async ({ popup }) => {
  await expect(popup).toHaveTitle("GitHub ThemeBridge");
});
