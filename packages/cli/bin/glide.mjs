#!/usr/bin/env node
// ◈ glide: the command. The CLI is written in TypeScript, so this tiny starter
// bundles it with esbuild (a few milliseconds), then runs it.
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", ".cache", "cli.mjs");
await build({
  entryPoints: [join(here, "..", "src", "cli.ts")], outfile: out,
  bundle: true, platform: "node", format: "esm", target: "node20",
  external: ["vite", "esbuild"], logLevel: "error",
});
const { main } = await import(pathToFileURL(out).href);
process.exitCode = await main(process.argv.slice(2), process.env.INIT_CWD ?? process.cwd());
