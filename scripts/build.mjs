import { cpSync, mkdirSync, rmSync } from "node:fs";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

await build({
  entryPoints: ["src/options.ts", "src/content.ts"],
  outdir: "dist",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome109",
});

cpSync("public/manifest.json", "dist/manifest.json");
cpSync("options.html", "dist/options.html");
cpSync("options.css", "dist/options.css");
