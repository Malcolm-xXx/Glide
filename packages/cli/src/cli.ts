// ◈ glide: seven commands. create · run · build · add · plugin · ai · publish.

import { existsSync, mkdirSync, writeFileSync, cpSync, readdirSync, readFileSync, renameSync, realpathSync } from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { glide } from "./plugin";
import { addPages } from "./pages";
import { buildProject } from "./project";
import { badName, checkPlugin, getShared, readPlugin, sharedPlugins, starterPlugin, takenOut } from "./plugins";
import { publish } from "./publish";
import { addPwa, COLORS, TRY_AGAIN } from "./pwa";

/** The CLI's own folder (its code runs from src/, .cache/ or dist/, one level down). */
const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** Where npm put a package: beside the CLI in Glide's own repo, next to it in an app's
 *  node_modules, or inside the CLI's own node_modules after a global install. */
function findPackage(name: string, from = CLI): string {
  let at = dirname(createRequire(join(from, "package.json")).resolve(name)); // its main file, then up to its own folder
  while (!(existsSync(join(at, "package.json")) && JSON.parse(readFileSync(join(at, "package.json"), "utf8")).name === name)) {
    if (dirname(at) === at) throw new Error(`I can't find ${name}. Run npm install in your app's folder.`);
    at = dirname(at);
  }
  return realpathSync(at);
}
const say = (s = "") => console.log(s);
const teal = (s: string) => (process.stdout.isTTY ? `\x1b[38;2;0;201;167m${s}\x1b[0m` : s);
const red = (s: string) => (process.stdout.isTTY ? `\x1b[31m${s}\x1b[0m` : s);
const amber = (s: string) => (process.stdout.isTTY ? `\x1b[33m${s}\x1b[0m` : s);

export const HELP = `${teal("◈ glide")}: if you can describe it, you can build it.

  glide create my-app   make a new app in the folder my-app
  glide run             open your app, and update it every time you save
  glide build           make the finished app in dist/: installable, works offline
  glide add confetti    add a plugin to your app (glide add on its own lists them)
  glide plugin new wave start a plugin of your own
  glide ai              teach AI coding tools to write Glide in your app
  glide publish         put your app online, and get its address
`;

// ── create ───────────────────────────────────────────────────
export function create(name: string | undefined, cwd: string): number {
  if (!name) { say(red("Give your app a folder name: glide create my-app")); return 1; }
  const dir = resolve(cwd, name);
  if (existsSync(dir) && readdirSync(dir).length) { say(red(`The folder ${name} already has files in it. Pick a new name.`)); return 1; }
  cpSync(join(CLI, "templates", "starter"), dir, { recursive: true });
  mkdirSync(join(dir, "public"), { recursive: true }); // pictures and fonts go here
  renameSync(join(dir, "gitignore"), join(dir, ".gitignore")); // npm drops files named .gitignore, so the template stores it without the dot
  writeAiGuide(dir);
  // A package.json, so anyone who gets the folder can npm install, then npm run dev.
  writeFileSync(join(dir, "package.json"), JSON.stringify({
    name: basename(dir).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "my-glide-app",
    private: true,
    scripts: { dev: "glide run", build: "glide build", preview: "glide preview" },
    devDependencies: { "@glide-dev/cli": `^${version()}` },
  }, null, 2) + "\n");
  say(`${teal("◈")} Made ${teal(basename(dir))}.`);
  say(`  app.glide            your app's name, theme and Nav`);
  say(`  screens/Home.glide   the first screen`);
  say(`  screens/Settings.glide`);
  say(`  public/              pictures and fonts: Image("cover.png") reads public/cover.png`);
  say(`  AGENTS.md            a guide that AI coding tools read, so they can write Glide`);
  say();
  say(`Next: cd ${name}, then ${teal("npm install")} and ${teal("npm run dev")}`);
  return 0;
}

const NAMED: Record<string, string> = { teal: "#00C9A7", amber: "#FFB340", red: "#FF5C6C", blue: "#4DA3FF", purple: "#9B8CFF", coral: "#FF8A5C", green: "#3DDC84", pink: "#FF6FB5", gray: "#A0A0C0", white: "#FFFFFF", black: "#0A0A0F" };
/** color: the app's own color. Words on it, and in it, are made dark or light enough to read. */
export function ownColor(said: string | undefined): string {
  const hex = NAMED[said ?? ""] ?? (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(said ?? "") ? said! : "");
  if (!hex) return "";
  const rgb = (h: string) => { const f = h.length === 4 ? h.replace(/[^#]/g, "$&$&") : h; return [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16)); };
  const light = (c: number[]) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const apart = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };
  const c = rgb(hex), mix = (to: number[], page: number[]) => { let t = 0, m = c; while (apart(m, page) < 4.6 && t < 1) { t += 0.04; m = c.map((x, i) => Math.round(x + (to[i]! - x) * t)); } return `rgb(${m.join(" ")})`; };
  const ink = c.map((x) => Math.round(x * 0.16)), on = apart(c, ink) >= 4.5 ? `rgb(${ink.join(" ")})` : "#fff";
  const day = mix([10, 10, 16], [238, 238, 245]), night = mix([255, 255, 255], [28, 28, 38]), glow = (a: number) => `rgb(${c.join(" ")} / ${a})`;
  const root = "html:root:root[data-theme]";
  return `${root}{--g-accent:${hex};--g-on-accent:${on};--g-accent-text:${night};--g-glow-1:${glow(0.28)};--g-glow-2:${glow(0.14)}}${root.replace("]", '="light"]')}{--g-accent-text:${day}}@media (prefers-color-scheme:light){${root.replace("]", '="auto"]')}{--g-accent-text:${day}}}`;
}

/** The phone's status bar, the same color as the page under it. theme: auto follows the device. */
export function statusBar(theme: string): string {
  const day = "#F6F6FA", one = (color: string, when = "") => `<meta name="theme-color" content="${color}"${when && ` media="(prefers-color-scheme: ${when})"`}>`;
  return theme === "auto" ? one(day, "light") + one(COLORS.background, "dark") : one(theme === "light" ? day : COLORS.background);
}

// ── The hidden .glide folder: the page Vite serves ───────────
function scaffold(dir: string, settings: Record<string, string>, dev: boolean) {
  const dot = join(dir, ".glide");
  mkdirSync(dot, { recursive: true });
  const theme = ["dark", "light", "auto"].includes(settings.theme ?? "") ? settings.theme : "auto";
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  writeFileSync(join(dot, "index.html"), `<!DOCTYPE html>
<html lang="en" data-theme="${theme}" data-layout="${settings.layout === "site" ? "site" : "app"}"${settings.layout === "narrow" ? ` data-width="narrow"` : ""}${settings.glow === "soft" || settings.glow === "none" ? ` data-glow="${settings.glow}"` : ""}${settings.motion === "lively" ? ` data-motion="lively"` : ""}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>${esc(settings.name || "My Glide App")}</title>
  ${statusBar(theme!)}
  <link rel="manifest" href="./manifest.json">
  <link rel="icon" href="./${esc(settings.icon || "icon-192.png")}">
  <link rel="apple-touch-icon" href="./${esc(settings.icon || "icon-192.png")}">${settings.about ? `\n  <meta name="description" content="${esc(settings.about)}">` : ""}
  <style>html,body{margin:0;height:100%;background:var(--g-bg)}#app{min-height:100%;display:flex;flex-direction:column}#app>div>.g-screen{flex:1}${ownColor(settings.color)}</style>${dev ? "" : `\n  <script>${TRY_AGAIN}</script>`}
</head>
<body><div id="app"></div><script type="module" src="./main.js"></script></body>
</html>
`);
  const font = settings.font
    ? `const f = document.createElement("style");
f.textContent = \`@font-face { font-family: "GlideCustom"; src: url(\"\${${JSON.stringify(settings.font)}.startsWith("http") ? ${JSON.stringify(settings.font)} : import.meta.env.BASE_URL + ${JSON.stringify(settings.font)}}\"); font-display: swap; } :root { --g-font: "GlideCustom", system-ui, sans-serif; }\`;
document.head.append(f);
` : "";
  // headings: a font just for titles and big numbers; everything else keeps font: (or the phone's own).
  const headings = settings.headings
    ? `const h = document.createElement("style");
h.textContent = \`@font-face { font-family: "GlideHeadings"; src: url(\"\${${JSON.stringify(settings.headings)}.startsWith("http") ? ${JSON.stringify(settings.headings)} : import.meta.env.BASE_URL + ${JSON.stringify(settings.headings)}}\"); font-display: swap; } :root { --g-font-headings: "GlideHeadings", var(--g-font); }\`;
document.head.append(h);
` : "";
  const head = `// Made by glide. Don't edit: change your .glide files instead.
import "@glide-dev/runtime/src/tokens.css";
import "@glide-dev/runtime/src/fluid.css";
import * as $ from "@glide-dev/runtime";
${font}${headings}`;
  writeFileSync(join(dot, "main.js"), dev ? `${head}
// While you work: if Flash finds a mistake, show it on the page in plain English.
import("virtual:glide-app").then((m) => $.start(document.getElementById("app"), m.default), async () => {
  const problems = await fetch("/__glide/problems").then((r) => r.json()).catch(() => []);
  const box = document.createElement("div");
  box.className = "glide-mistakes";
  box.setAttribute("role", "alert");
  box.innerHTML = \`<style>.glide-mistakes{box-sizing:border-box;position:fixed;inset:0;display:grid;place-items:start center;padding:24px 16px;background:var(--g-bg);font-family:var(--g-font);color:var(--g-text);overflow:auto}
.glide-mistakes>div{box-sizing:border-box;max-width:560px;width:100%;background:var(--g-panel);border:1px solid var(--g-glass-line);border-top:4px solid var(--g-red);border-radius:20px;padding:20px;box-shadow:var(--g-shadow)}
.glide-mistakes h1{font-size:20px;margin:0 0 4px}.glide-mistakes p{margin:0 0 14px;color:var(--g-muted)}
.glide-mistakes li{margin:10px 0;font-family:var(--g-font-mono);font-size:14px;line-height:1.5}.glide-mistakes li.warning{color:var(--g-amber)}.glide-mistakes ul{padding-left:18px;margin:0}</style>
<div><h1><span style="color:var(--g-accent-text)">◈</span> Flash found a mistake</h1><p>Fix it and save. This page updates by itself.</p><ul></ul></div>\`;
  const list = box.querySelector("ul");
  for (const p of problems) { const li = document.createElement("li"); li.className = p.level; li.textContent = p.message; list.append(li); }
  if (!problems.length) list.innerHTML = "<li>Something stopped your app from starting. Look at the terminal for details.</li>";
  document.body.append(box);
});
` : `${head}import app from "virtual:glide-app";
// The code is in assets/, so the folder above it is where the app lives: "" at the top of an address, "/water" at name.github.io/water.
// Not in assets/? Then it's being worked on (this file is shared with glide run), and it is at the top.
const folder = /^(.*)\\/assets\\/[^/]*$/.exec(new URL(import.meta.url).pathname)?.[1] ?? "";
$.start(document.getElementById("app"), app, folder);
$.offerInstall(app.settings); // install: off in app.glide turns this off
// The offline copy is the whole app, so it waits until the page in front of the person has loaded.
if ("serviceWorker" in navigator) $.whenReady(() => navigator.serviceWorker.register(folder + "/sw.js").catch(() => {})); // not ready yet: the next visit tries again
`);
  return dot;
}

function viteConfig(dir: string, dev: boolean) {
  dir = realpathSync.native(dir); // Vite works with real paths; a folder reached through a link (like /var on a Mac) or a short Windows name (RUNNER~1) would confuse it
  const { settings, problems, pages = [] } = buildProject(dir);
  const root = scaffold(dir, settings, dev);
  const runtime = findPackage("@glide-dev/runtime"), flash = findPackage("@glide-dev/flash"), d3 = findPackage("@glide-dev/3d");
  const three = findPackage("three", d3); // Vite may serve it, so it goes on the allow list
  return {
    settings, problems, pages,
    config: {
      root, base: "./", configFile: false as const, logLevel: "warn" as const, clearScreen: false,
      publicDir: join(dir, "public"),
      plugins: [glide(dir, { dev })],
      resolve: { alias: [
        { find: /^@glide-dev\/runtime$/, replacement: join(runtime, "src", "index.ts") },
        { find: /^@glide-dev\/runtime\/(.*)$/, replacement: join(runtime, "$1") },
        { find: /^@glide-dev\/flash$/, replacement: join(flash, "src", "index.ts") }, // loaded only by the Run component
        { find: /^@glide-dev\/3d$/, replacement: join(d3, "src", "index.ts") }, // loaded only by screens with a Model
      ] },
      server: { fs: { allow: [runtime, flash, d3, three, dir] }, hmr: { overlay: false } },
    },
  };
}

function report(problems: { level: string; message: string }[]) {
  for (const p of problems) say(p.level === "error" ? red(`✗ ${p.message}`) : amber(`! ${p.message}`));
}

// ── run ──────────────────────────────────────────────────────
export async function run(dir: string, port = 5180): Promise<number> {
  if (!existsSync(dir)) { say(red(`There's no folder ${dir}.`)); return 1; }
  refreshAiGuide(dir);
  const { createServer } = await import("vite");
  const { config, problems, settings } = viteConfig(dir, true);
  report(problems);
  const server = await createServer({ ...config, server: { ...config.server, port, host: true } });
  await server.listen();
  say(`${teal("◈")} ${settings.name || "Your app"} is running at ${teal(server.resolvedUrls?.local[0] ?? `http://localhost:${port}/`)}`);
  say(`  Save any .glide file and the page updates. Mistakes show on the page in plain English. Ctrl-C stops.`);
  void newerGlide(dir); // not waited for: the app is already running
  void takenOut(dir).then((all) => { for (const p of all) say(amber(`The ${p.name} plugin was taken out of Glide's list: ${p.why} Delete plugins/${p.name}, and the lines that use it.`)); });
  return 0;
}

/** Says when a newer Glide is out, once a day at most. It only asks npm for the latest version number,
 *  and stays quiet when npm can't be reached, on a build server, or with GLIDE_UPDATES=off. It never updates anything. */
export async function newerGlide(dir: string, ask: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (env.CI || env.GLIDE_UPDATES === "off") return;
  try {
    const asked = join(dir, ".glide", "update-asked"), today = new Date().toDateString();
    if (existsSync(asked) && readFileSync(asked, "utf8") === today) return;
    const answer = await ask("https://registry.npmjs.org/@glide-dev/cli/latest", { signal: AbortSignal.timeout(3000) });
    if (!answer.ok) return;
    const { version: latest } = await answer.json() as { version?: unknown };
    if (typeof latest !== "string" || !/^\d+\.\d+\.\d+$/.test(latest)) return;
    mkdirSync(dirname(asked), { recursive: true });
    writeFileSync(asked, today);
    if (latest.localeCompare(version(), "en", { numeric: true }) > 0) say(`${teal("◈")} A newer Glide is out (${latest}). To get it: ${teal("npm install @glide-dev/cli@latest")}`);
  } catch { /* no internet, or a slow one: never mind */ }
}

// ── build ────────────────────────────────────────────────────
export async function build(dir: string): Promise<number> {
  if (!existsSync(dir)) { say(red(`There's no folder ${dir}.`)); return 1; }
  dir = realpathSync.native(dir);
  refreshAiGuide(dir);
  const { config, problems, settings, pages } = viteConfig(dir, false);
  report(problems);
  if (problems.some((p) => p.level === "error")) { say(red("Fix the mistakes above, then build again.")); return 1; }
  const { build: viteBuild } = await import("vite");
  const dist = join(dir, "dist");
  await viteBuild({ ...config, build: {
    outDir: dist, emptyOutDir: true, reportCompressedSize: false,
    chunkSizeWarningLimit: 700, // three.js is big on purpose, and only loads for screens with a Model
    rollupOptions: { output: { manualChunks: (id: string) => /[\\/](three|3d)[\\/]/.test(id) ? "glide-3d" : undefined } },
  } });
  addPwa(dist, settings);
  addPages(dist, pages, settings, process.env.GLIDE_FOLDER); // after the offline list, which only needs the first page
  say(`${teal("◈")} Built ${settings.name || "your app"} in dist/. It can be installed, and it works offline.`);
  return 0;
}

/** Serve the finished app in dist/ (to try installing it and going offline). */
export async function preview(dir: string, port = 5181): Promise<number> {
  const { preview: vitePreview } = await import("vite");
  if (!existsSync(join(dir, "dist"))) { say(red("There's no finished app yet. Run glide build first.")); return 1; }
  const server = await vitePreview({ root: dir, configFile: false, logLevel: "warn", build: { outDir: "dist" }, preview: { port, host: true } });
  say(`${teal("◈")} The finished app is at ${teal(server.resolvedUrls?.local[0] ?? `http://localhost:${port}/`)}`);
  return 0;
}

// ── add: copy a plugin from Glide's gallery into plugins/ ──
const GALLERY = join(CLI, "plugins");
/** The first comment lines of a plugin's .glide file: what it does and how to use it. */
const aboutPlugin = (name: string) => aboutIn(join(GALLERY, name));
function aboutIn(folder: string): string[] {
  const file = readdirSync(folder).find((f) => f.endsWith(".glide"));
  if (!file) return [];
  const lines: string[] = [];
  for (const l of readFileSync(join(folder, file), "utf8").split("\n")) { if (!l.startsWith("--")) break; lines.push(l.replace(/^--\s?/, "")); }
  return lines;
}
/** The version written in a plugin's .glide file: -- Version 1.0 */
function versionIn(folder: string): string {
  const file = readdirSync(folder).find((f) => f.endsWith(".glide"));
  return (file && /^--\s*Version (\d+(?:\.\d+)*)/m.exec(readFileSync(join(folder, file), "utf8"))?.[1]) || "";
}
const inApp = (dir: string) => existsSync(join(dir, "app.glide")) || existsSync(join(dir, "screens"));
export async function add(name: string | undefined, dir: string, ask: typeof fetch = fetch): Promise<number> {
  const all = existsSync(GALLERY) ? readdirSync(GALLERY).filter((f) => !f.startsWith(".")).sort() : [];
  if (!name) {
    say(`${teal("◈")} Plugins you can add with ${teal("glide add <name>")}:`);
    for (const p of all) say(`  ${teal(p.padEnd(10))} ${aboutPlugin(p)[0]?.replace(/^\w+: /, "") ?? ""}`);
    const others = Object.entries(await sharedPlugins(ask, 3000) ?? {}).filter(([n, p]) => !p.gone && !all.includes(n));
    if (others.length) say(`Made by other people:`);
    for (const [n, p] of others) say(`  ${teal(n.padEnd(10))} ${p.about} (by ${p.by})`);
    return 0;
  }
  name = name.toLowerCase();
  if (!all.includes(name)) {
    const theirs = badName(name) ? undefined : (await sharedPlugins(ask))?.[name];
    if (theirs) return addShared(name, theirs, dir, ask);
    say(red(`There's no plugin called "${name}" yet.`));
    say(`  The plugins are ${all.join(", ")}. Or make your own: glide plugin new ${badName(name) ? "wave" : name}`);
    return 1;
  }
  if (!inApp(dir)) { say(red(`This folder isn't a Glide app. Go into your app's folder first, then glide add ${name}.`)); return 1; }
  const into = join(dir, "plugins", name);
  if (existsSync(into)) {
    say(`${teal("◈")} ${name} is already in your app, in plugins/${name}.`);
    const yours = versionIn(into), newest = versionIn(join(GALLERY, name));
    if (newest && yours !== newest) say(`  Yours is ${yours ? `version ${yours}` : "from before versions"}, and version ${newest} is out. To get it, delete plugins/${name} and add it again. Changes you made in that folder go too, so keep a copy of them.`);
    return 0;
  }
  cpSync(join(GALLERY, name), into, { recursive: true });
  say(`${teal("◈")} Added ${teal(name)} to plugins/${name}.`);
  for (const l of aboutPlugin(name)) say(`  ${l}`);
  return 0;
}

/** A plugin someone else made and shared. Its JavaScript can do anything the app can, so say so. */
async function addShared(name: string, p: import("./plugins").Shared, dir: string, ask: typeof fetch): Promise<number> {
  if (p.gone) { say(red(`${name} was taken out of Glide's list: ${p.gone}`)); return 1; }
  if (!inApp(dir)) { say(red(`This folder isn't a Glide app. Go into your app's folder first, then glide add ${name}.`)); return 1; }
  const into = join(dir, "plugins", name);
  if (existsSync(into)) {
    const yours = versionIn(into);
    say(`${teal("◈")} ${name} is already in your app, in plugins/${name}.`);
    if (yours !== p.version) say(`  Yours is version ${yours || "unknown"}, and version ${p.version} is out. To get it, delete plugins/${name} and add it again.`);
    return 0;
  }
  try { await getShared(name, p, into, ask); } catch (e) { say(red((e as Error).message)); return 1; }
  say(`${teal("◈")} Added ${teal(name)} ${p.version} by ${p.by} to plugins/${name}.`);
  for (const l of aboutIn(into)) say(`  ${l}`);
  if (Object.keys(p.files).some((f) => f.endsWith(".js"))) say(amber(`  Someone else made this. Its JavaScript can see everything in your app, so read plugins/${name} before you use it.`));
  return 0;
}

// ── plugin: start one of your own, and check it's ready to share ──
export function plugin(what: string | undefined, name: string | undefined, dir: string): number {
  if (what !== "new" && what !== "check") { say(`${teal("glide plugin new wave")} starts a plugin called wave.\n${teal("glide plugin check wave")} says if it's ready to share.`); return what ? 1 : 0; }
  name = name?.toLowerCase();
  const bad = badName(name);
  if (bad || !name) { say(red(bad)); return 1; }
  if (!inApp(dir)) { say(red(`This folder isn't a Glide app. Go into your app's folder first, then glide plugin ${what} ${name}.`)); return 1; }
  const folder = join(dir, "plugins", name);
  if (what === "new") {
    if (existsSync(join(GALLERY, name))) { say(red(`Glide already has a plugin called ${name}. Pick another name, or add that one: glide add ${name}`)); return 1; }
    if (existsSync(folder)) { say(red(`There's already a plugins/${name} in your app. Pick another name.`)); return 1; }
    mkdirSync(folder, { recursive: true });
    for (const [file, text] of Object.entries(starterPlugin(name))) writeFileSync(join(folder, file), text);
    const use = aboutIn(folder)[1]!.trim();
    say(`${teal("◈")} Made plugins/${name}. It works already: put this on a screen and tap it.`);
    say(`  ${teal(use)}`);
    say(`  ${name}.glide says what it's called, and ${name}.js says what it does. Change them, and the app updates.`);
    return 0;
  }
  if (!existsSync(folder)) { say(red(`There's no plugins/${name} in your app. To start it: glide plugin new ${name}`)); return 1; }
  const { wrong, know } = checkPlugin(name, readPlugin(folder));
  if (wrong.length) { say(red(`${name} isn't ready to share yet:`)); for (const w of wrong) say(`  ${w}`); return 1; }
  say(`${teal("◈")} ${name} is ready to share.`);
  for (const k of know) say(`  ${k}`);
  say(`  To share it, give someone the plugins/${name} folder. They put it in their own app's plugins folder.`);
  return 0;
}

// ── ai: a guide to Glide where AI coding tools look for one ──
const GUIDE = /<!-- glide guide: start(?: (\d+\.\d+\.\d+))?[^>]*-->[\s\S]*?<!-- glide guide: end -->/;
const version = (): string => JSON.parse(readFileSync(join(CLI, "package.json"), "utf8")).version;
/** Puts the guide in AGENTS.md, and points CLAUDE.md to it. Anything else already in those files stays. */
export function writeAiGuide(dir: string): void {
  const read = (f: string) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : "");
  const guide = `<!-- glide guide: start ${version()}. Glide updates this part; write your own notes outside it -->\n${readFileSync(join(CLI, "templates", "AI.md"), "utf8").trim()}\n<!-- glide guide: end -->`;
  const agents = read("AGENTS.md");
  writeFileSync(join(dir, "AGENTS.md"), GUIDE.test(agents) ? agents.replace(GUIDE, () => guide) : `${agents.trim() ? `${agents.trimEnd()}\n\n` : ""}${guide}\n`);
  const claude = read("CLAUDE.md");
  if (!claude.includes("@AGENTS.md")) writeFileSync(join(dir, "CLAUDE.md"), `${claude.trim() ? `${claude.trimEnd()}\n\n` : ""}@AGENTS.md\n`);
}
/** After Glide is updated, run and build bring the app's guide up to date too. An app with no guide,
 *  or with one from a newer Glide (someone else's on the team), is left alone. */
export function refreshAiGuide(dir: string): void {
  const file = join(dir, "AGENTS.md");
  try {
    const had = existsSync(file) && GUIDE.exec(readFileSync(file, "utf8"));
    if (!had || (had[1] && had[1].localeCompare(version(), "en", { numeric: true }) >= 0)) return;
    writeAiGuide(dir);
    say(`${teal("◈")} Updated the Glide guide in ${teal("AGENTS.md")} to match your Glide.`);
  } catch { /* a guide that can't be written never stops the app */ }
}
export function ai(dir: string): number {
  if (!existsSync(join(dir, "app.glide")) && !existsSync(join(dir, "screens"))) { say(red("This folder isn't a Glide app. Go into your app's folder first, then glide ai.")); return 1; }
  const had = existsSync(join(dir, "AGENTS.md"));
  writeAiGuide(dir);
  say(`${teal("◈")} ${had ? "Updated the Glide guide in" : "Made"} ${teal("AGENTS.md")}. AI coding tools that read it can now write Glide in this app.`);
  say(`  Your own notes in AGENTS.md and CLAUDE.md are kept. After you update Glide, npm run dev and npm run build update the guide too.`);
  say(`  Using an AI chat instead? Give it the words in AGENTS.md first.`);
  return 0;
}

export async function main(args: string[], cwd: string): Promise<number> {
  const [cmd, arg] = args;
  const port = Number(args.find((a) => a.startsWith("--port="))?.slice(7)) || undefined;
  switch (cmd) {
    case "create": return create(arg, cwd);
    case "run": return run(resolve(cwd, arg && !arg.startsWith("--") ? arg : "."), port);
    case "build": return build(resolve(cwd, arg && !arg.startsWith("--") ? arg : "."));
    case "preview": return preview(resolve(cwd, arg && !arg.startsWith("--") ? arg : "."), port);
    case "add": return add(arg, cwd);
    case "plugin": return plugin(arg, args[2], cwd);
    case "ai": return ai(cwd);
    case "publish": return publish(cwd, args.slice(1), build, { say, teal, red, amber });
    case undefined: case "help": case "--help": case "-h": say(HELP); return 0;
    default: say(red(`I don't know "glide ${cmd}".`)); say(HELP); return 1;
  }
}
