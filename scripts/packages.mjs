// The packages people install, in the order npm needs them: each one after the ones it uses.
import { readFileSync } from "node:fs";

export const packages = ["3d", "flash", "runtime", "cli", "create-glide"];

export const readPackage = (p) => JSON.parse(readFileSync(new URL(`../packages/${p}/package.json`, import.meta.url), "utf8"));

export function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/** The packages whose version isn't on npm yet. Stops if npm can't be asked, so it never guesses. */
export async function notOnNpm() {
  const left = [];
  for (const p of packages) {
    const { name, version } = readPackage(p);
    const answer = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2f")}/${version}`);
    if (answer.status === 404) left.push(p);
    else if (!answer.ok) throw new Error(`npm answered ${answer.status} about ${name}. Try again in a while.`);
  }
  return left;
}
