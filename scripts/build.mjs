import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = `${root}dist`;

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

await Promise.all([
  build({
    absWorkingDir: root,
    entryPoints: { popup: "src/popup/popup.ts", first: "src/popup/first.ts", content: "src/content/content.ts", background: "src/background.ts" },
    outdir: dist,
    bundle: true,
    format: "iife",
    target: "chrome123",
    charset: "utf8",
    logLevel: "warning",
  }),
  cp(`${root}src/manifest.json`, `${dist}/manifest.json`),
  cp(`${root}src/icons`, `${dist}/icons`, { recursive: true }),
  cp(`${root}src/popup/popup.html`, `${dist}/popup.html`),
  cp(`${root}src/popup/popup.css`, `${dist}/popup.css`),
]);

console.log("Built the extension in dist/");
