// A Glide project on disk: app.glide plus one file per screen in screens/.
// Flash reads them as one piece of code; mistakes are reported with their own file and line.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { compile, type Problem } from "@glide-dev/flash";

export interface Part { file: string; first: number; lines: number }
export interface Built {
  /** The JavaScript module, or null while there are mistakes. */
  code: string | null;
  /** Mistakes and notes, each starting with its file and line: "screens/Home.glide, line 4: …". */
  problems: { level: Problem["level"]; message: string }[];
  settings: Record<string, string>;
  files: string[];
}

/** The .glide files of a project, app.glide first, then the screens (Home first). */
export function glideFiles(dir: string): string[] {
  const files: string[] = [];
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
    settings[s.name] = s.value.kind === "Text" ? s.value.value : s.value.kind === "Ref" ? s.value.path.join(".") : "";
  const font = settings.font;
  if (font && !/^https?:/.test(font) && /\.(woff2?|ttf|otf)(\?.*)?$/i.test(font) && !existsSync(join(dir, "public", font.split("?")[0]!)))
    problems.push({ level: "warning", message: `app.glide: I can't find public/${font}. Put your font file there; until then your app uses the phone's own font.` });
  return { code: r.code, problems, settings, files };
}
