// A Glide project on disk: app.glide plus one file per screen in screens/.
// Flash reads them as one piece of code; mistakes are reported with their own file and line.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { pictureSize } from "./pwa";
import { compile, pages, type Page, type Problem } from "@glide-dev/flash";

export interface Part { file: string; first: number; lines: number }
export interface Built {
  /** The JavaScript module, or null while there are mistakes. */
  code: string | null;
  /** Mistakes and notes, each starting with its file and line: "screens/Home.glide, line 4: …". */
  problems: { level: Problem["level"]; message: string }[];
  settings: Record<string, string>;
  files: string[];
  /** Every screen, for the pages address: makes. */
  pages?: Page[];
}

/** The .glide files of a project: plugins and your own parts first (each folder in plugins/, then parts/), then app.glide, then the screens (Home first). */
export function glideFiles(dir: string): string[] {
  const files: string[] = [];
  const plugins = join(dir, "plugins");
  if (existsSync(plugins)) for (const p of readdirSync(plugins).sort()) {
    const folder = join(plugins, p);
    if (statSync(folder).isDirectory()) files.push(...readdirSync(folder).filter((f) => f.endsWith(".glide")).sort().map((f) => `plugins/${p}/${f}`));
  }
  const parts = join(dir, "parts");
  if (existsSync(parts)) files.push(...readdirSync(parts).filter((f) => f.endsWith(".glide")).sort().map((f) => `parts/${f}`));
  if (existsSync(join(dir, "app.glide"))) files.push("app.glide");
  const screens = join(dir, "screens");
  if (existsSync(screens)) {
    const names = readdirSync(screens).filter((f) => f.endsWith(".glide")).sort((a, b) =>
      a === "Home.glide" ? -1 : b === "Home.glide" ? 1 : a.localeCompare(b));
    files.push(...names.map((f) => `screens/${f}`));
  }
  return files;
}

/** Read the whole project and turn it into one JavaScript module. */
export function buildProject(dir: string, dev = false): Built {
  const files = glideFiles(dir);
  if (!files.length) return { code: null, problems: [{ level: "error", message: `I can't find any Glide code in ${dir}. Add app.glide, or a screen in screens/.` }], settings: {}, files };
  const parts: Part[] = [];
  let source = "", line = 1;
  for (const file of files) {
    const text = readFileSync(join(dir, file), "utf8").replace(/\r\n/g, "\n").replace(/\n*$/, "\n");
    const lines = text.split("\n").length - 1;
    parts.push({ file, first: line, lines });
    source += text;
    line += lines;
  }
  const r = compile(source, { format: "module", dev });
  const where = (n: number) => {
    const p = parts.find((x) => n >= x.first && n < x.first + x.lines) ?? parts[parts.length - 1]!;
    return `${p.file}, line ${n - p.first + 1}`;
  };
  const problems = r.problems.map((p) => ({ level: p.level, message: p.message.replace(/^Line (\d+):/, (_, n) => `${where(Number(n))}:`) }));
  const settings: Record<string, string> = {};
  for (const s of r.program?.body ?? []) if (s.kind === "Setting")
    settings[s.name] = s.value.kind === "Text" ? s.value.value : s.value.kind === "Ref" ? s.value.path.join(".") : s.value.kind === "Color" ? s.value.value : "";
  const font = settings.font;
  if (font && !/^https?:/.test(font) && /\.(woff2?|ttf|otf)(\?.*)?$/i.test(font) && !existsSync(join(dir, "public", font.split("?")[0]!)))
    problems.push({ level: "warning", message: `app.glide: I can't find public/${font}. Put your font file there; until then your app uses the phone's own font.` });
  const headings = settings.headings;
  if (headings && !/^https?:/.test(headings) && /\.(woff2?|ttf|otf)(\?.*)?$/i.test(headings) && !existsSync(join(dir, "public", headings.split("?")[0]!)))
    problems.push({ level: "warning", message: `app.glide: I can't find public/${headings}. Put your font file there; until then titles use the same font as everything else.` });
  const logo = settings.icon && /\.png(\?.*)?$/i.test(settings.icon) ? join(dir, "public", settings.icon.split("?")[0]!) : "";
  if (logo && !existsSync(logo))
    problems.push({ level: "warning", message: `app.glide: I can't find public/${settings.icon}. Put your logo there; until then your app uses the ◈ icon.` });
  else if (logo) {
    const s = pictureSize(readFileSync(logo));
    if (!s) problems.push({ level: "warning", message: `app.glide: public/${settings.icon} doesn't look like a .png picture. Save it again as a PNG.` });
    else if (s.width !== s.height) problems.push({ level: "warning", message: `app.glide: your logo is ${s.width} by ${s.height}. Logos need to be square, like 512 by 512, or phones squash them.` });
    else if (s.width < 512) problems.push({ level: "warning", message: `app.glide: your logo is ${s.width} by ${s.height}. Make it at least 512 by 512 so it stays sharp on big screens.` });
  }
  for (const a of r.program?.actions ?? []) {
    const file = join(dir, a.from);
    if (existsSync(file) && !/\bexport\s+default\b|\bexport\s*\{[^}]*\bdefault\b/.test(readFileSync(file, "utf8")))
      problems.push({ level: "error", message: `${a.from}: this file doesn't say what ${a.name} does. Start its function with export default, like export default function ${a.name[0]!.toLowerCase()}${a.name.slice(1)}() {` });
  }
  for (const m of models(r.program)) {
    const at = `${where(m.line)}:`;
    const file = join(dir, "public", m.src.split("?")[0]!);
    if (!existsSync(file)) problems.push({ level: "warning", message: `${at} I can't find public/${m.src}. Put the 3D file there; until then the Model shows its about: words.` });
    else if (statSync(file).size > BIG_MODEL)
      problems.push({ level: "warning", message: `${at} public/${m.src} is ${(statSync(file).size / 1e6).toFixed(1)} MB. Big models load slowly on phones; try to keep them under 2 MB (most 3D apps can shrink a .glb when they save it).` });
  }
  return { code: r.code, problems, settings, files, pages: r.program ? pages(r.program) : [] };
}

const BIG_MODEL = 2_000_000;

/** Every Model("…glb") in the code whose file lives in the project (not on the web). */
function models(program: unknown): { src: string; line: number }[] {
  const found: { src: string; line: number }[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    const o = n as { kind?: string; name?: string; line?: number; args?: { kind: string; value?: unknown }[] };
    if (o.kind === "Call" && o.name === "Model") {
      const src = o.args?.find((a) => a.kind !== "NamedArg");
      if (src?.kind === "Text" && typeof src.value === "string" && /\.(glb|gltf)(\?.*)?$/i.test(src.value) && !/^https?:/.test(src.value))
        found.push({ src: src.value, line: o.line ?? 1 });
    }
    Object.values(o).forEach(walk);
  };
  walk(program);
  return found;
}
