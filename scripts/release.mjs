// Used by .github/workflows/release.yml.
//   node scripts/release.mjs check     is there a version here that npm doesn't have?
//   node scripts/release.mjs publish   put it on npm (GitHub only: npm trusts that workflow, so no password is kept)
import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { packages, readPackage, notOnNpm } from "./packages.mjs";

const versions = new Set(packages.map((p) => readPackage(p).version));
if (versions.size > 1) { console.error(`◈ The packages have different versions: ${[...versions].join(", ")}.`); process.exit(1); }
const [version] = versions;
const left = await notOnNpm();

if (process.argv[2] === "publish") {
  // Any that are already there are skipped, so a run that stopped halfway can simply be run again.
  for (const p of left) execFileSync("npm", ["publish", "-w", `packages/${p}`, "--access", "public", ...process.argv.slice(3)],
    { cwd: new URL("..", import.meta.url), stdio: "inherit" });
  console.log(left.length ? `◈ Glide ${version} is on npm.` : `◈ Glide ${version} was already on npm.`);
} else {
  console.log(left.length ? `◈ Glide ${version} is new. It goes to npm once every test passes.` : `◈ Glide ${version} is already on npm. Nothing to send.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `new=${left.length > 0}\n`);
}
