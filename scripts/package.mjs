import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(await readFile(`${root}package.json`, "utf8"));

/** Packs a built extension for the stores, with its manifest at the top of the zip. */
async function pack(browser, folder) {
  const files = {};
  for (const entry of await readdir(`${root}${folder}`, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name === ".gitignore") continue;
    const path = `${entry.parentPath}/${entry.name}`.replaceAll("\\", "/");
    files[path.slice(`${root}${folder}/`.length)] = await readFile(path);
  }
  // The key keeps the ID the same when the extension is loaded from a folder. Stores give it an ID of their own, and can refuse the key.
  const { key, ...manifest } = JSON.parse(files["manifest.json"].toString());
  files["manifest.json"] = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  const name = `release/hubcoat-${version}-${browser}.zip`;
  await writeFile(`${root}${name}`, zipSync(files));
  console.log(`Packed ${Object.keys(files).length} files in ${name}`);
}

await rm(`${root}release`, { recursive: true, force: true });
await mkdir(`${root}release`);
// Keeps the folder out of git.
await writeFile(`${root}release/.gitignore`, "*\n");
await Promise.all([pack("chromium", "dist"), pack("firefox", "dist-firefox")]);
