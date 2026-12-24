// Making plugins and sharing them: glide plugin new, glide plugin check, and glide add for plugins other people made.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compile, COMPONENTS } from "@glide-dev/flash";

/** Where shared plugins live: a public list, and the files of each plugin. Every one was read and let in by Glide's own people. */
const SHARED = "https://raw.githubusercontent.com/Malcolm-xXx/glide-plugins";
export const SHARE_AT = "https://github.com/Malcolm-xXx/glide-plugins";
const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, FILE = /^[a-z0-9][a-z0-9-]*\.(glide|js|md)$/;
const BIG = 100_000;
/** good-morning → GoodMorning */
const word = (name: string) => name.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");

export const badName = (name: string | undefined): string =>
  !name ? "Give your plugin a name: glide plugin new wave"
  : !NAME.test(name) ? `Use small letters and numbers for the name, with - between words, like good-morning.`
  : COMPONENTS.has(word(name)) ? `${word(name)} is already one of Glide's own words. Pick another name, like my-${name}.` : "";

/** The two files a new plugin starts with. It works as it is, so there's something to try and change. */
export function starterPlugin(name: string): Record<string, string> {
  const W = word(name);
  return {
    [`${name}.glide`]: `-- ${W}: says hello to someone. Change this line to say what your plugin does.
--   Button("Say hello") → ${W}("Ada")
-- Version 1.0
Action(${W}, from: "plugins/${name}/${name}.js")
`,
    [`${name}.js`]: `// → ${W}("Ada") runs this. "Ada" arrives here as who.
export default function ${W[0]!.toLowerCase() + W.slice(1)}(who) {
  if (!who) throw new Error("Say who to greet."); // plain words: they show in a Toast
  return \`Hello, \${who}!\`; // words you give back show in a Toast, or are kept with: answer is ${W}("Ada")
}
`,
  };
}

const secret = /sb_secret_|\bsk[-_](live|test|proj|ant)|\bgh[pousr]_\w{20}|github_pat_|\bAKIA[0-9A-Z]{16}\b|-----BEGIN [A-Z ]*PRIVATE KEY/;
/** What stops a plugin from being shared, in plain words, and what people should know about it. */
export function checkPlugin(name: string, files: Record<string, string>): { wrong: string[]; know: string[] } {
  const wrong: string[] = [], know: string[] = [];
  const bad = badName(name);
  if (bad) wrong.push(bad);
  const glide = files[`${name}.glide`];
  if (!glide) return { wrong: [...wrong, `A plugin needs ${name}.glide, with its Part or Action.`], know };
  const notes = glide.split("\n").filter((l) => l.startsWith("--")).map((l) => l.replace(/^--\s?/, ""));
  if (!/^\w+: \S/.test(notes[0] ?? "")) wrong.push(`Start ${name}.glide by saying what it does, like -- ${word(name)}: says hello.`);
  if (/Change this line to say/.test(glide)) wrong.push(`Say what your plugin does on the first line of ${name}.glide.`);
  if (!notes.some((l) => /^ {2,}\S/.test(l))) wrong.push(`Show how to use it under that, like --   Button("Go") → ${word(name)}`);
  if (!/^--\s*Version \d+(\.\d+)*\s*$/m.test(glide)) wrong.push(`Add its version, like -- Version 1.0`);
  // The code has to read as Glide, with something pretend in each setting it asks for.
  const needs = [...glide.matchAll(/needs:\s*([a-z]\w*(?:\s*,\s*[a-z]\w*)*)/g)].flatMap((m) => m[1]!.split(/\s*,\s*/));
  for (const p of compile(`${glide}\n${needs.map((n) => `${n}: "pk"\n`).join("")}Screen(Home)\n  Text("Hi")\n`).problems)
    if (p.level === "error") wrong.push(`${name}.glide, ${p.message[0]!.toLowerCase()}${p.message.slice(1)}`);
  for (const m of glide.matchAll(/from:\s*"([^"]*)"/g)) {
    const file = m[1]!.startsWith(`plugins/${name}/`) ? m[1]!.slice(`plugins/${name}/`.length) : "";
    if (!file || !(file in files)) wrong.push(`${name}.glide uses ${m[1]}, which isn't in plugins/${name}.`);
  }
  for (const [file, text] of Object.entries(files)) {
    if (!FILE.test(file)) { wrong.push(`${file} can't be shared. A plugin holds .glide, .js and .md files, named in small letters.`); continue; }
    if (text.length > BIG) wrong.push(`${file} is too big. Keep each file under 100 KB, so people can read it.`);
    if (secret.test(text)) wrong.push(`${file} has what looks like a secret key in it. Take it out, and make a new key: the old one may have been seen.`);
    if (!file.endsWith(".js")) continue;
    if (text.split("\n").some((l) => l.length > 500)) wrong.push(`${file} has lines too long to read. Share the code as you wrote it, not squashed.`);
    if (/\bimport\s*\(|^\s*import\b|\brequire\s*\(|^\s*export\b.*\bfrom\b/m.test(text)) wrong.push(`${file} brings in other code. A plugin has to hold everything it uses, so people can read it.`);
    if (/\beval\s*\(|\bnew\s+Function\b|\.innerHTML\s*=|document\.write/.test(text)) wrong.push(`${file} uses eval, new Function, innerHTML or document.write, which can let other people's code in. Find another way.`);
    const to = [...new Set([...text.matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]!.toLowerCase()))];
    if (to.length) know.push(`It mentions ${to.join(", ")}.`);
  }
  if (needs.length) know.push(`It needs ${needs.map((n) => `${n}:`).join(", ")} in app.glide.`);
  return { wrong, know };
}
export function readPlugin(folder: string): Record<string, string> {
  return Object.fromEntries(readdirSync(folder).filter((f) => !f.startsWith(".") && f !== "from.json")
    .map((f) => [f, statSync(join(folder, f)).isFile() ? readFileSync(join(folder, f), "utf8") : ""]));
}

export const fingerprint = (text: string) => createHash("sha256").update(text).digest("hex");
/** One plugin in the shared list. at: the exact save its files are read from. gone: why it was taken out. */
export interface Shared { version: string; by: string; about: string; at: string; files: Record<string, string>; gone?: string }
const isShared = (v: unknown): v is Shared => {
  const p = v as Shared | null;
  return !!p && typeof p === "object" && [p.version, p.by, p.about].every((x) => typeof x === "string" && x.length < 300 && !/[\x00-\x1f\x7f]/.test(x)) && /^[0-9a-f]{40}$/.test(p.at)
    && !!p.files && typeof p.files === "object" && Object.keys(p.files).length > 0 && Object.keys(p.files).length <= 10
    && Object.entries(p.files).every(([f, h]) => FILE.test(f) && /^[0-9a-f]{64}$/.test(h));
};
/** The shared list, or null when it can't be reached. */
export async function sharedPlugins(ask: typeof fetch = fetch, wait = 8000): Promise<Record<string, Shared> | null> {
  try {
    const r = await ask(`${SHARED}/main/index.json`, { signal: AbortSignal.timeout(wait) });
    if (!r.ok) return null;
    const list = (await r.json() as { plugins?: Record<string, unknown> }).plugins ?? {};
    return Object.fromEntries(Object.entries(list).filter((e): e is [string, Shared] => NAME.test(e[0]) && isShared(e[1])));
  } catch { return null; }
}
/** Gets every file, and only writes them when each one is exactly what was let in. */
export async function getShared(name: string, p: Shared, into: string, ask: typeof fetch = fetch): Promise<void> {
  const files: Record<string, string> = {};
  for (const [file, print] of Object.entries(p.files)) {
    const r = await ask(`${SHARED}/${p.at}/plugins/${name}/${file}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!r?.ok) throw new Error(`I couldn't get ${name}. Check your connection and try again.`);
    const text = await r.text();
    if (fingerprint(text) !== print) throw new Error(`${file} isn't the file that was checked, so I didn't add ${name}. Nothing was changed.`);
    files[file] = text;
  }
  mkdirSync(into, { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(into, file), text);
  writeFileSync(join(into, "from.json"), `${JSON.stringify({ name, version: p.version, by: p.by, at: p.at }, null, 2)}\n`);
}
/** Shared plugins in this app that have been taken out of the list since, with why. Asks nothing if the app has none. */
export async function takenOut(dir: string, ask: typeof fetch = fetch): Promise<{ name: string; why: string }[]> {
  const folder = join(dir, "plugins");
  const mine = existsSync(folder) ? readdirSync(folder).filter((n) => NAME.test(n) && existsSync(join(folder, n, "from.json"))) : [];
  if (!mine.length) return [];
  const list = await sharedPlugins(ask, 3000);
  return mine.flatMap((name) => list?.[name]?.gone ? [{ name, why: list[name]!.gone! }] : []);
}
