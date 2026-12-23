// Gives Glide its next version number, the same one in every package.
//   npm run new-version          0.1.1 becomes 0.1.2
//   npm run new-version 0.2.0    exactly this one
// Then commit and push: GitHub tests it and puts it on npm.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { packages, readPackage, newer } from "./packages.mjs";

const now = readPackage(packages[0]).version;
const next = process.argv[2] ?? now.replace(/\d+$/, (n) => Number(n) + 1);
if (!/^\d+\.\d+\.\d+$/.test(next)) stop(`"${next}" is not a version number. Write three numbers, like 0.2.0.`);
if (!newer(next, now)) stop(`${next} is not newer than ${now}.`);

const names = packages.map((p) => readPackage(p).name);
for (const p of packages) {
  const file = new URL(`../packages/${p}/package.json`, import.meta.url);
  const data = JSON.parse(readFileSync(file, "utf8"));
  data.version = next;
  for (const name of names) if (data.dependencies?.[name]) data.dependencies[name] = `^${next}`;
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}
execFileSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"],
  { cwd: new URL("..", import.meta.url), stdio: "inherit", shell: process.platform === "win32" });
console.log(`◈ Glide is now ${next} here. Commit and push it, and GitHub puts it on npm.`);

function stop(why) { console.error(`◈ ${why}`); process.exit(1); }
