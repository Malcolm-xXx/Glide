import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { create, build, main, HELP } from "../src/cli";
import { buildProject, glideFiles } from "../src/project";
import { icon, manifest, serviceWorker } from "../src/pwa";

const tmp = () => mkdtempSync(join(tmpdir(), "glide-test-"));
const quiet = async <T,>(fn: () => T | Promise<T>) => {
  const log = console.log; console.log = () => {};
  try { return await fn(); } finally { console.log = log; }
};

describe("font:", () => {
  it("a font file that isn't in public/ gets a friendly note", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    writeFileSync(join(dir, "a", "app.glide"), 'font: "fonts/Brand.woff2"\n' + readFileSync(join(dir, "a", "app.glide"), "utf8"));
    expect(buildProject(join(dir, "a")).problems).toEqual([{ level: "warning",
      message: "app.glide: I can't find public/fonts/Brand.woff2. Put your font file there; until then your app uses the phone's own font." }]);
  });
  it("a font from a web address isn't looked for on disk", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    writeFileSync(join(dir, "a", "app.glide"), 'font: "https://example.com/Brand.woff2"\n' + readFileSync(join(dir, "a", "app.glide"), "utf8"));
    expect(buildProject(join(dir, "a")).problems).toEqual([]);
  });
});

describe("Model files", () => {
  const app = async (code: string) => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    writeFileSync(join(dir, "a", "screens", "Home.glide"), code);
    return join(dir, "a");
  };
  it("a model file that isn't in public/ gets a friendly note with its file and line", async () => {
    const dir = await app('Screen(Home)\n  Model("models/shoe.glb", about: "A shoe")\n');
    expect(buildProject(dir).problems.map((p) => p.message)).toEqual([
      "screens/Home.glide, line 2: I can't find public/models/shoe.glb. Put the 3D file there; until then the Model shows its about: words."]);
  });
  it("a model over 2 MB gets a note about phones", async () => {
    const dir = await app('Model("big.glb", about: "A big thing")\n');
    writeFileSync(join(dir, "public", "big.glb"), Buffer.alloc(2_500_000));
    expect(buildProject(dir).problems[0]!.message).toContain("public/big.glb is 2.5 MB. Big models load slowly on phones");
  });
  it("a model that's there and small is fine", async () => {
    const dir = await app('Model("gem.glb", about: "A gem")\n');
    writeFileSync(join(dir, "public", "gem.glb"), "pretend model");
    expect(buildProject(dir).problems).toEqual([]);
  });
});

describe("glide create", () => {
  it("makes the starter app: app.glide, two screens, a public folder", async () => {
    const dir = tmp();
    expect(await quiet(() => create("my-app", dir))).toBe(0);
    const app = join(dir, "my-app");
    for (const f of ["app.glide", "screens/Home.glide", "screens/Settings.glide", ".gitignore", "public"]) expect(existsSync(join(app, f))).toBe(true);
  });
  it("won't write over a folder that already has files", async () => {
    const dir = tmp();
    mkdirSync(join(dir, "taken")); writeFileSync(join(dir, "taken", "x.txt"), "");
    expect(await quiet(() => create("taken", dir))).toBe(1);
  });
  it("the starter app has no mistakes", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    expect(buildProject(join(dir, "a")).problems).toEqual([]);
  });
});

describe("Reading a project", () => {
  it("app.glide comes first, then Home, then the other screens", () => {
    const dir = tmp();
    mkdirSync(join(dir, "screens"));
    for (const f of ["app.glide", "screens/Zoo.glide", "screens/Home.glide", "screens/About.glide"]) writeFileSync(join(dir, f), 'Text("x")\n');
    expect(glideFiles(dir)).toEqual(["app.glide", "screens/Home.glide", "screens/About.glide", "screens/Zoo.glide"]);
  });
  it("a mistake names its own file and line, not a line in the joined code", () => {
    const dir = tmp();
    mkdirSync(join(dir, "screens"));
    writeFileSync(join(dir, "app.glide"), 'name: "Test"\n\nNav\n  Home → /\n');
    writeFileSync(join(dir, "screens/Home.glide"), 'Screen(Home)\n  Buton("Go")\n');
    const r = buildProject(dir);
    expect(r.code).toBeNull();
    expect(r.problems.map((p) => p.message)).toEqual([`screens/Home.glide, line 2: I don't know "Buton". Did you mean Button?`]);
  });
  it("settings from app.glide are read for the manifest", () => {
    const dir = tmp();
    writeFileSync(join(dir, "app.glide"), 'name: "Pulse Notes"\ntheme: dark\nText("hi")\n');
    expect(buildProject(dir).settings).toEqual({ name: "Pulse Notes", theme: "dark" });
  });
  it("an empty folder says what to add", () =>
    expect(buildProject(tmp()).problems[0]!.message).toContain("I can't find any Glide code"));
});

describe("PWA files", () => {
  it("the icon is a real PNG of the right size, dark with teal", () => {
    const png = icon(192);
    expect([...png.subarray(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(192);
    const raw = inflateSync(png.subarray(41, png.length - 12 - 4));
    const px = (x: number, y: number) => [...raw.subarray(y * (192 * 3 + 1) + 1 + x * 3, y * (192 * 3 + 1) + 4 + x * 3)];
    expect(px(0, 0)).toEqual([0x0a, 0x0a, 0x0f]); // corner: background
    expect(px(96, 96)).toEqual([0x00, 0xc9, 0xa7]); // middle: the solid diamond
  });
  it("the manifest uses the app's name and opens like an app", () => {
    const m = manifest({ name: "Pulse Notes" });
    expect([m.name, m.display, m.start_url, m.icons.length]).toEqual(["Pulse Notes", "standalone", "./", 2]);
  });
});

/** A pretend browser for the service worker: caches, fetch, and an off switch for the internet. */
function fakeBrowser(sw: string) {
  const store = new Map<string, Map<string, Response>>();
  const origin = "https://app.test";
  const abs = (u: string | Request) => new URL(typeof u === "string" ? u : u.url, origin + "/").href.replace(/\?.*$/, "");
  let online = true;
  const net = new Map<string, string>([[origin + "/", "<html>app</html>"], [origin + "/assets/app.js", "js"], ["https://api.test/apps", '["Tidy"]']]);
  const fetch = async (u: string | Request) => {
    if (!online) throw new TypeError("offline");
    const body = net.get(abs(u));
    return body === undefined ? new Response("", { status: 404 }) : new Response(body, { status: 200 });
  };
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const c = store.get(name)!;
    return {
      addAll: async (urls: string[]) => { for (const u of urls) c.set(abs(u), await fetch(abs(u))); },
      put: async (req: Request | string, res: Response) => { c.set(abs(req), res); },
      match: async (req: Request | string) => c.get(abs(req))?.clone(),
      keys: async () => [...c.keys()],
    };
  };
  const caches = {
    open, keys: async () => [...store.keys()], delete: async (k: string) => store.delete(k),
    match: async (req: Request | string) => { for (const c of store.values()) { const hit = c.get(abs(req)); if (hit) return hit.clone(); } },
  };
  const handlers: Record<string, (e: any) => void> = {};
  const self = { addEventListener: (t: string, f: (e: any) => void) => { handlers[t] = f; }, skipWaiting: () => {}, clients: { claim: () => {} } };
  new Function("self", "caches", "fetch", "location", "Response", sw)(self, caches, fetch, { origin }, Response);
  const event = async (type: string, extra: object = {}) => {
    let p: Promise<unknown> = Promise.resolve();
    const e = { ...extra, waitUntil: (x: Promise<unknown>) => { p = x; }, respondWith: (x: Promise<unknown>) => { p = x; } };
    handlers[type]!(e);
    return p;
  };
  return {
    install: () => event("install"),
    offline: () => { online = false; },
    get: async (url: string, mode = "cors") => {
      const res = (await event("fetch", { request: { method: "GET", url: new URL(url, origin + "/").href, mode } })) as Response | undefined;
      return res ? res.text() : undefined;
    },
  };
}

describe("The service worker: works offline", () => {
  const sw = serviceWorker(["assets/app.js"], "v1");
  it("with the internet off, opening the app still shows it", async () => {
    const b = fakeBrowser(sw);
    await b.install();
    b.offline();
    expect(await b.get("/", "navigate")).toBe("<html>app</html>");
    expect(await b.get("/assets/app.js")).toBe("js");
  });
  it("Data from the internet: fresh when online, the last copy when offline", async () => {
    const b = fakeBrowser(sw);
    await b.install();
    expect(await b.get("https://api.test/apps")).toBe('["Tidy"]');
    await new Promise((r) => setTimeout(r, 0)); // let the copy save
    b.offline();
    expect(await b.get("https://api.test/apps")).toBe('["Tidy"]');
  });
});

describe("glide build (the real thing)", () => {
  let dist = "";
  beforeAll(async () => {
    const dir = tmp();
    await quiet(() => create("app", dir));
    const app = join(dir, "app");
    writeFileSync(join(app, "app.glide"), 'font: "fonts/My Brand.woff2"\n' + readFileSync(join(app, "app.glide"), "utf8"));
    mkdirSync(join(app, "public", "fonts")); writeFileSync(join(app, "public", "fonts", "My Brand.woff2"), "pretend font");
    writeFileSync(join(app, "screens", "Gem.glide"), 'Screen(Gem)\n  Model("models/gem.glb", about: "The Glide gem") {spin}\n');
    mkdirSync(join(app, "public", "models")); writeFileSync(join(app, "public", "models", "gem.glb"), "pretend model");
    expect(await quiet(() => build(app))).toBe(0);
    dist = join(dir, "app", "dist");
  }, 60_000);
  it("makes the page, the code, the manifest, the icons and the service worker", () => {
    for (const f of ["index.html", "manifest.json", "icon-192.png", "icon-512.png", "sw.js"]) expect(existsSync(join(dist, f))).toBe(true);
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(html).toContain('rel="manifest"');
    expect(html).toContain("<title>My App</title>");
  });
  it("the service worker caches every file the app needs", () => {
    const sw = readFileSync(join(dist, "sw.js"), "utf8");
    const js = readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0];
    expect(sw).toContain(js);
    expect(sw).toContain("manifest.json");
  });
  it("leaves the Studio-only line numbers out of the finished app", () => {
    const js = readFileSync(join(dist, readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(js).not.toMatch(/line:\s*\d/);
  });  it("font: puts your font in the app, uses it everywhere, and keeps it for offline", () => {
    expect(existsSync(join(dist, "fonts", "My Brand.woff2"))).toBe(true);
    const js = readFileSync(join(dist, readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(js).toContain("GlideCustom");
    expect(js).toContain("fonts/My Brand.woff2");
    expect(readFileSync(join(dist, "sw.js"), "utf8")).toContain("./fonts/My Brand.woff2");
  });
  it("three.js is a separate file, so it only downloads when a Model appears", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    const main = readFileSync(join(dist, html.match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(main).not.toContain("WebGLRenderer");
    const chunks = readdirSync(join(dist, "assets")).filter((f: string) => f.endsWith(".js"));
    expect(chunks.some((f: string) => readFileSync(join(dist, "assets", f), "utf8").includes("WebGLRenderer"))).toBe(true);
  });
  it("model files are kept for offline", () =>
    expect(readFileSync(join(dist, "sw.js"), "utf8")).toContain("./models/gem.glb"));
  it("the finished app offers to install itself", () => {
    const js = readFileSync(join(dist, readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(js).toContain("beforeinstallprompt");
    expect(js).toContain("Add to Home Screen");
  });
});

describe("glide (help and unknown commands)", () => {
  it("glide on its own explains the four commands", async () => {
    expect(await quiet(() => main([], tmp()))).toBe(0);
    for (const c of ["create", "run", "build", "publish"]) expect(HELP).toContain(`glide ${c}`);
  });
  it("glide publish says Drop Store isn't open yet", async () => expect(await quiet(() => main(["publish"], tmp()))).toBe(0));
  it("an unknown command fails kindly", async () => expect(await quiet(() => main(["deploy"], tmp()))).toBe(1));
});
