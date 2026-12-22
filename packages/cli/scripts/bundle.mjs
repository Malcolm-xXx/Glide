// Bundles the CLI into one file. `npm pack` and `npm publish` run this first (prepack),
// so people who install Glide get dist/cli.mjs and never need to compile TypeScript.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export async function bundle(outfile = join(root, "dist", "cli.mjs")) {
  await build({
    entryPoints: [join(root, "src", "cli.ts")], outfile,
    bundle: true, platform: "node", format: "esm", target: "node20",
    external: ["vite", "esbuild"], logLevel: "error",
  });
  return outfile;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await bundle();
