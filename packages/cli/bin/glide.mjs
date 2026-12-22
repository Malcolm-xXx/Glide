#!/usr/bin/env node
// ◈ glide: the command. Installed from npm, it runs the ready-made dist/cli.mjs.
// Inside Glide's own repo (where src/ is), it bundles the TypeScript first with esbuild
// (a few milliseconds), so changes to the CLI show up straight away.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let file = join(root, "dist", "cli.mjs");
if (existsSync(join(root, "src", "cli.ts"))) {
  const { bundle } = await import("../scripts/bundle.mjs");
  file = await bundle(join(root, ".cache", "cli.mjs"));
}
const { main } = await import(pathToFileURL(file).href);
// npm run starts in the folder of package.json. In an app that is the app itself; anywhere else
// (like Glide's own repo) INIT_CWD says which folder the person was in.
const here = process.cwd();
process.exitCode = await main(process.argv.slice(2), existsSync(join(here, "app.glide")) ? here : process.env.INIT_CWD ?? here);
