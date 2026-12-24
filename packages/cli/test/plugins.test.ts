import { describe, it, expect } from "vitest";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { add, main } from "../src/cli";
import { buildProject } from "../src/project";
import { checkPlugin, fingerprint, readPlugin, starterPlugin, takenOut } from "../src/plugins";

const heard = async (work: () => number | Promise<number>) => {
  const log = console.log, lines: string[] = [];
  console.log = (s = "") => { lines.push(String(s)); };
  try { return { code: await work(), said: lines.join("\n") }; } finally { console.log = log; }
};
const app = () => {
  const dir = mkdtempSync(join(tmpdir(), "glide-plug-"));
  mkdirSync(join(dir, "screens"));
  writeFileSync(join(dir, "app.glide"), 'name: "Test"\n');
  writeFileSync(join(dir, "screens", "Home.glide"), 'Screen(Home)\n  Text("Hi")\n');
  return dir;
};

describe("glide plugin new", () => {
  it("makes a plugin that works as it is", async () => {
    const dir = app();
    const r = await heard(() => main(["plugin", "new", "good-morning"], dir));
    expect([r.code, r.said.includes('Button("Say hello") → GoodMorning("Ada")')]).toEqual([0, true]);
    writeFileSync(join(dir, "screens", "Home.glide"), 'Screen(Home)\n  Button("Say hello") → GoodMorning("Ada")\n');
    expect(buildProject(dir).problems).toEqual([]);
    const made = await import(`data:text/javascript,${encodeURIComponent(readFileSync(join(dir, "plugins/good-morning/good-morning.js"), "utf8"))}`);
    expect(made.default("Ada")).toBe("Hello, Ada!");
  });
  it("a plugin file that's been emptied gets a plain explanation", async () => {
    const dir = app();
    await heard(() => main(["plugin", "new", "wave"], dir));
    writeFileSync(join(dir, "plugins/wave/wave.js"), "function wave() {}\n");
    expect(buildProject(dir).problems.map((p) => p.message)).toEqual([expect.stringContaining("plugins/wave/wave.js: this file doesn't say what Wave does. Start its function with export default")]);
  });
  it("says what's wrong with a name, and never writes over a plugin", async () => {
    const dir = app();
    for (const [name, says] of [["card", "already one of Glide's own words"], ["../up", "small letters"], ["listen", "already has a plugin"], [undefined, "Give your plugin a name"]] as const) {
      const r = await heard(() => main(["plugin", "new", ...(name ? [name] : [])], dir));
      expect(r.code).toBe(1);
      expect(r.said).toContain(says);
    }
    expect(existsSync(join(dir, "plugins"))).toBe(false);
    await heard(() => main(["plugin", "new", "wave"], dir));
    expect((await heard(() => main(["plugin", "new", "wave"], dir))).said).toContain("already a plugins/wave");
  });
});

describe("glide plugin check", () => {
  const good = () => { const f = starterPlugin("wave"); f["wave.glide"] = f["wave.glide"]!.replace(" Change this line to say what your plugin does.", ""); return f; };
  it("a finished plugin is ready, and a new one is asked to say what it does", async () => {
    expect(checkPlugin("wave", good()).wrong).toEqual([]);
    expect(checkPlugin("wave", starterPlugin("wave")).wrong).toEqual(["Say what your plugin does on the first line of wave.glide."]);
  });
  it("Glide's own plugins pass it", () => {
    const all = join(__dirname, "../plugins");
    for (const p of readdirSync(all).filter((f) => !f.startsWith("."))) expect([p, checkPlugin(p, readPlugin(join(all, p))).wrong.filter((w) => !/innerHTML/.test(w))]).toEqual([p, []]);
  });
  it("finds what shouldn't be shared", () => {
    const js = (text: string) => checkPlugin("wave", { ...good(), "wave.js": text });
    expect(js('import x from "left-pad";\nexport default x;').wrong[0]).toContain("brings in other code");
    expect(js("export default () => eval('1')").wrong[0]).toContain("eval");
    expect(js(`export default 1; // ${"x".repeat(600)}`).wrong[0]).toContain("too long to read");
    expect(js('export default () => "sb_secret_abc"').wrong[0]).toContain("secret key");
    expect(js('export default () => fetch("https://api.example.com/x")').know).toEqual(["It mentions api.example.com."]);
    expect(checkPlugin("wave", { ...good(), "run.sh": "" }).wrong[0]).toContain("run.sh can't be shared");
  });
});

describe("glide add: plugins other people made", () => {
  const files = starterPlugin("wave"), at = "a".repeat(40);
  const listed = (more = {}) => ({ plugins: { wave: { version: "1.0", by: "Ada", about: "Says hello", at, files: Object.fromEntries(Object.entries(files).map(([f, t]) => [f, fingerprint(t)])), ...more } } });
  const web = (list: unknown, change = "") => (async (url: string) => {
    if (String(url).endsWith("/main/index.json")) return new Response(JSON.stringify(list));
    const file = String(url).split("/").pop()!;
    return String(url).includes(`/${at}/plugins/wave/`) && files[file] ? new Response(files[file] + change) : new Response("", { status: 404 });
  }) as unknown as typeof fetch;
  it("adds the exact files that were checked, and says to read them", async () => {
    const dir = app();
    const r = await heard(() => add("wave", dir, web(listed())));
    expect(r.code).toBe(0);
    expect(r.said).toContain("Someone else made this");
    expect(readFileSync(join(dir, "plugins/wave/wave.js"), "utf8")).toBe(files["wave.js"]);
    expect(buildProject(dir).problems).toEqual([]);
  });
  it("adds nothing when a file has changed, or its name points somewhere else", async () => {
    const dir = app();
    expect((await heard(() => add("wave", dir, web(listed(), " ")))).said).toContain("isn't the file that was checked");
    expect((await heard(() => add("wave", dir, web(listed({ files: { "../../app.glide": "b".repeat(64) } }))))).said).toContain('no plugin called "wave"');
    expect(existsSync(join(dir, "plugins"))).toBe(false);
  });
  it("one that was taken out can't be added, and an app that has it is told", async () => {
    const dir = app(), gone = web(listed({ gone: "It sent people's notes away." }));
    expect(await heard(() => add("wave", dir, gone))).toMatchObject({ code: 1, said: expect.stringContaining("taken out of Glide's list") });
    await heard(() => add("wave", dir, web(listed())));
    expect(await takenOut(dir, gone)).toEqual([{ name: "wave", why: "It sent people's notes away." }]);
    let asked = 0;
    expect(await takenOut(app(), (async () => { asked++; return new Response("{}"); }) as unknown as typeof fetch)).toEqual([]);
    expect(asked).toBe(0);
  });
  it("with no internet, it still says what there is", async () => {
    const off = (async () => { throw new Error("off"); }) as unknown as typeof fetch;
    expect((await heard(() => add("rockets", app(), off))).said).toContain("glide plugin new rockets");
    expect((await heard(() => add(undefined, app(), off))).code).toBe(0);
  });
});
