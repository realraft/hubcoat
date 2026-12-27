import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

const readJson = async (path) => JSON.parse(await readFile(`${root}src/${path}`, "utf8"));

/** What is in the extension but was made by others. Their licenses have to come along with it. */
const THIRD_PARTY = {
  "jsonc-parser": "node_modules/jsonc-parser/LICENSE.md",
  "Octicons (the pictures of files and folders in the popup)": "src/popup/octicons.LICENSE.txt",
};

const thirdPartyLicenses = async () =>
  (await Promise.all(Object.entries(THIRD_PARTY).map(async ([name, path]) => `${name}\n\n${(await readFile(`${root}${path}`, "utf8")).trim()}\n`)))
    .join(`\n${"-".repeat(80)}\n\n`);

/** Code and manifest entries of one browser are in src/browsers. Everything else is the same for all. */
async function buildFor(browser, target, folder) {
  const out = `${root}${folder}`;
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const manifest = { ...(await readJson("manifest.json")), ...(await readJson(`browsers/${browser}/manifest.json`)) };
  await Promise.all([
    build({
      absWorkingDir: root,
      entryPoints: { popup: "src/popup/popup.ts", first: "src/popup/first.ts", content: "src/content/content.ts", background: "src/background.ts" },
      alias: { "#browser": `./src/browsers/${browser}/browser.ts` },
      outdir: out,
      bundle: true,
      format: "iife",
      target,
      charset: "utf8",
      logLevel: "warning",
    }),
    writeFile(`${out}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`),
    cp(`${root}src/icons`, `${out}/icons`, { recursive: true }),
    cp(`${root}src/popup/popup.html`, `${out}/popup.html`),
    cp(`${root}src/popup/popup.css`, `${out}/popup.css`),
    cp(`${root}LICENSE`, `${out}/LICENSE.txt`),
    writeFile(`${out}/THIRD-PARTY-LICENSES.txt`, await thirdPartyLicenses()),
  ]);
  console.log(`Built the extension for ${browser} in ${folder}/`);
}

await Promise.all([
  buildFor("chromium", "chrome123", "dist"),
  buildFor("firefox", "firefox140", "dist-firefox"),
]);
// Keeps the folder out of git.
await writeFile(`${root}dist-firefox/.gitignore`, "*\n");
