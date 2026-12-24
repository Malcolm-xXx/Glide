import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { newerGlide, refreshAiGuide, writeAiGuide, create, ai, build, main, ownColor, statusBar, HELP } from "../src/cli";
import { buildProject, glideFiles } from "../src/project";
import { icon, manifest, serviceWorker, pictureSize, TRY_AGAIN } from "../src/pwa";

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
  it("a headings font that isn't in public/ gets a friendly note", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    writeFileSync(join(dir, "a", "app.glide"), 'headings: "fonts/Display.woff2"\n' + readFileSync(join(dir, "a", "app.glide"), "utf8"));
    expect(buildProject(join(dir, "a")).problems).toEqual([{ level: "warning",
      message: "app.glide: I can't find public/fonts/Display.woff2. Put your font file there; until then titles use the same font as everything else." }]);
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
  it("gives the app a package.json, so npm install and npm run dev work on any computer", async () => {
    const dir = tmp();
    await quiet(() => create("My Shop!", dir));
    const made = JSON.parse(readFileSync(join(dir, "My Shop!", "package.json"), "utf8"));
    const cli = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8"));
    expect(made.name).toBe("my-shop");
    expect(made.scripts).toEqual({ dev: "glide run", build: "glide build", preview: "glide preview" });
    expect(made.devDependencies).toEqual({ "@glide-dev/cli": "^" + cli.version });
    expect(readFileSync(join(dir, "My Shop!", ".gitignore"), "utf8")).toContain("node_modules");
  });
  it("every Glide package has the same version, so npm create glide always gets matching parts", () => {
    const versions = ["3d", "cli", "create-glide", "flash", "runtime"].map((p) => JSON.parse(readFileSync(join(__dirname, "..", "..", p, "package.json"), "utf8")).version);
    expect(new Set(versions).size).toBe(1);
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
    expect(m.id).toBe("./"); // a lasting id, so a store can install it with navigator.install
  });
  it("your own logo, a line about the app and a screenshots folder go into the manifest", () => {
    const root = tmp();
    mkdirSync(join(root, "images")); mkdirSync(join(root, "screenshots"));
    writeFileSync(join(root, "images", "logo.png"), icon(512));
    writeFileSync(join(root, "screenshots", "2-wide.png"), Buffer.concat([icon(16).subarray(0, 16), Buffer.from([0, 0, 5, 0, 0, 0, 2, 208])]));
    writeFileSync(join(root, "screenshots", "1-phone.png"), Buffer.concat([icon(16).subarray(0, 16), Buffer.from([0, 0, 1, 184, 0, 0, 3, 132])]));
    writeFileSync(join(root, "screenshots", "notes.txt"), "not a picture");
    const m = manifest({ name: "Focus Garden", about: "Grow a plant while you work", icon: "images/logo.png" }, root);
    expect(m.description).toBe("Grow a plant while you work");
    expect(m.icons).toEqual([{ src: "images/logo.png", sizes: "512x512", type: "image/png", purpose: "any" }]);
    expect(m.screenshots).toEqual([
      { src: "screenshots/1-phone.png", sizes: "440x900", type: "image/png", form_factor: "narrow" },
      { src: "screenshots/2-wide.png", sizes: "1280x720", type: "image/png", form_factor: "wide" },
    ]);
    expect(manifest({ name: "Plain" }, root).icons.length).toBe(2); // no icon: the ◈ icons
  });
  it("reads the size of a .jpg and a .webp too", () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x03, 0x84, 0x01, 0xb8, 3, 0, 0, 0, 0]);
    expect(pictureSize(jpg)).toEqual({ width: 440, height: 900, type: "image/jpeg" });
    const webp = Buffer.alloc(32); webp.write("RIFF", 0, "latin1"); webp.write("WEBPVP8X", 8, "latin1"); webp.writeUIntLE(1279, 24, 3); webp.writeUIntLE(719, 27, 3);
    expect(pictureSize(webp)).toEqual({ width: 1280, height: 720, type: "image/webp" });
    expect(pictureSize(Buffer.from("hello"))).toBe(null);
  });
  it("a logo that's missing, not square or small gets a friendly note", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    const app = join(dir, "a");
    writeFileSync(join(app, "app.glide"), 'icon: "logo.png"\n' + readFileSync(join(app, "app.glide"), "utf8"));
    expect(buildProject(app).problems[0]!.message).toContain("I can't find public/logo.png");
    writeFileSync(join(app, "public", "logo.png"), icon(192));
    expect(buildProject(app).problems[0]!.message).toContain("at least 512 by 512");
    writeFileSync(join(app, "public", "logo.png"), icon(512));
    expect(buildProject(app).problems).toEqual([]);
  });
});

/** A pretend browser for the service worker: caches, fetch, and an off switch for the internet. */
function fakeBrowser(sw: string) {
  const store = new Map<string, Map<string, Response>>();
  const origin = "https://app.test";
  const abs = (u: string | Request) => new URL(typeof u === "string" ? u : u.url, origin + "/").href.replace(/\?.*$/, "");
  let online = true;
  const types = new Map<string, string>();
  const net = new Map<string, string>([[origin + "/", "<html>app</html>"], [origin + "/assets/app.js", "js"], ["https://api.test/apps", '["Tidy"]']]);
  const fetch = async (u: string | Request) => {
    if (!online) throw new TypeError("offline");
    const body = net.get(abs(u));
    return body === undefined ? new Response("", { status: 404 }) : new Response(body, { status: 200, headers: { "content-type": types.get(abs(u)) ?? "text/plain" } });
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
    host: (path: string, body: string, type?: string) => { net.set(origin + path, body); types.set(origin + path, type ?? "text/plain"); },
    get: async (url: string, mode = "cors", signedInAs = "") => {
      const res = (await event("fetch", { request: { method: "GET", url: new URL(url, origin + "/").href, mode, headers: new Headers(signedInAs ? { Authorization: `Bearer ${signedInAs}` } : {}) } })) as Response | undefined;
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
  it("while the host switches versions, a web page in place of the code is never kept", async () => {
    const b = fakeBrowser(sw);
    b.host("/assets/app.js", "<html>app</html>", "text/html; charset=utf-8");
    await expect(b.install()).rejects.toThrow("Not ready yet: ./assets/app.js");
    b.host("/assets/app.js", "js", "application/javascript");
    await b.install();
    b.offline();
    expect(await b.get("/assets/app.js")).toBe("js");
  });
  it("a wrong answer for a file opened later isn't kept either", async () => {
    const b = fakeBrowser(sw);
    await b.install();
    b.host("/pic.png", "<html>app</html>", "text/html");
    await b.get("/pic.png");
    b.host("/pic.png", "picture", "image/png");
    expect(await b.get("/pic.png")).toBe("picture");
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

describe("The service worker: what's yours stays yours", () => {
  const sw = serviceWorker(["assets/app.js"], "v1");
  const saved = () => new Promise((r) => setTimeout(r, 0));
  it("data read with a sign-in goes straight to the internet and is never kept", async () => {
    const b = fakeBrowser(sw);
    await b.install();
    expect(await b.get("https://api.test/apps", "cors", "ada")).toBeUndefined(); // left to the browser
    await saved();
    b.offline();
    await expect(b.get("https://api.test/apps")).resolves.toBe(""); // nothing was kept for the next person
  });
  it("the same goes for data from the app's own address", async () => {
    const b = fakeBrowser(sw);
    await b.install();
    b.host("/api/notes", "Ada's note");
    expect(await b.get("/api/notes", "cors", "ada")).toBeUndefined();
    await saved();
    b.offline();
    await expect(b.get("/api/notes")).rejects.toThrow("offline");
  });
  it("a copy anyone may see is still kept for offline, and isn't handed out as someone's own", async () => {
    const b = fakeBrowser(sw);
    await b.install();
    await b.get("https://api.test/apps");
    await saved();
    b.offline();
    expect(await b.get("https://api.test/apps")).toBe('["Tidy"]');
    expect(await b.get("https://api.test/apps", "cors", "ada")).toBeUndefined();
  });
});

describe("An app that couldn't load its code tries again by itself", () => {
  const page = (fetchFile: () => Promise<unknown>) => {
    const kept = new Map<string, string>(), asked: unknown[] = [], waits: number[] = [];
    let heard: (e: unknown) => void = () => {}, opened = 0;
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: unknown) => { kept.set(k, String(v)); } };
    new Function("addEventListener", "location", "sessionStorage", "window", "fetch", "setTimeout", TRY_AGAIN)(
      (_: string, f: typeof heard) => { heard = f; }, { origin: "https://a.test", reload: () => { opened++; } }, storage, {},
      (u: string, o: unknown) => { asked.push([u, o]); return fetchFile(); }, (f: () => void, ms: number) => { waits.push(ms); f(); });
    const fail = async (target: object) => { heard({ target }); await new Promise((r) => setTimeout(r, 0)); };
    return { fail, asked, waits, opened: () => opened };
  };
  const code = { tagName: "SCRIPT", src: "https://a.test/assets/app.js" };
  it("asks for the file past anything kept, then opens the page again, waiting longer each time, six times at most", async () => {
    const p = page(async () => ({}));
    for (let i = 0; i < 9; i++) await p.fail(code);
    expect(p.asked[0]).toEqual([code.src, { cache: "reload" }]);
    expect(p.opened()).toBe(6);
    expect(p.waits).toEqual([0, 2000, 4000, 8000, 16000, 32000]);
  });
  it("does nothing with no internet, or for a picture or another site's file", async () => {
    const off = page(async () => { throw new TypeError("offline"); });
    await off.fail(code);
    expect(off.opened()).toBe(0);
    const p = page(async () => ({}));
    await p.fail({ tagName: "IMG", src: "https://a.test/a.png" });
    await p.fail({ tagName: "SCRIPT", src: "https://other.test/x.js" });
    expect(p.asked).toEqual([]);
  });
});

describe("glide build (the real thing)", () => {
  let dist = "";
  beforeAll(async () => {
    const dir = tmp();
    await quiet(() => create("app", dir));
    const app = join(dir, "app");
    writeFileSync(join(app, "app.glide"), 'font: "fonts/My Brand.woff2"\nheadings: "fonts/Display.woff2"\nglow: soft\nmotion: lively\nlayout: narrow\ncolor: #F0B429\n' + readFileSync(join(app, "app.glide"), "utf8"));
    mkdirSync(join(app, "public", "fonts")); writeFileSync(join(app, "public", "fonts", "My Brand.woff2"), "pretend font"); writeFileSync(join(app, "public", "fonts", "Display.woff2"), "pretend font");
    writeFileSync(join(app, "screens", "Gem.glide"), 'Screen(Gem)\n  Model("models/gem.glb", about: "The Glide gem") {spin}\n');
    mkdirSync(join(app, "public", "models")); writeFileSync(join(app, "public", "models", "gem.glb"), "pretend model");
    writeFileSync(join(app, "public", "_headers"), "/*\n  X-Content-Type-Options: nosniff\n");
    expect(await quiet(() => build(app))).toBe(0);
    dist = join(dir, "app", "dist");
  }, 60_000);
  it("makes the page, the code, the manifest, the icons and the service worker", () => {
    for (const f of ["index.html", "manifest.json", "icon-192.png", "icon-512.png", "sw.js"]) expect(existsSync(join(dist, f))).toBe(true);
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(html).toContain('rel="manifest"');
    expect(html).toContain("<title>My App</title>");
    expect(html).toContain('data-layout="app" data-width="narrow"');
    expect(html).toContain("--g-accent:#F0B429");
    expect(html.indexOf("glide-again")).toBeGreaterThan(0); // listening before the code is asked for
    expect(html.indexOf("glide-again")).toBeLessThan(html.indexOf('type="module"'));
  });
  it("the service worker caches every file the app needs", () => {
    const sw = readFileSync(join(dist, "sw.js"), "utf8");
    const js = readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0];
    expect(sw).toContain(js);
    expect(sw).toContain("manifest.json");
  });
  it("notes for the web host (_headers) go in dist but not in the offline copy", () => {
    expect(existsSync(join(dist, "_headers"))).toBe(true);
    expect(readFileSync(join(dist, "sw.js"), "utf8")).not.toContain("_headers");
  });
  it("leaves the Sandbox-only line numbers out of the finished app", () => {
    const js = readFileSync(join(dist, readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(js).not.toMatch(/line:\s*\d/);
  });  it("font: puts your font in the app, uses it everywhere, and keeps it for offline", () => {
    expect(existsSync(join(dist, "fonts", "My Brand.woff2"))).toBe(true);
    const js = readFileSync(join(dist, readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(js).toContain("GlideCustom");
    expect(js).toContain("fonts/My Brand.woff2");
    expect(readFileSync(join(dist, "sw.js"), "utf8")).toContain("./fonts/My Brand.woff2");
  });
  it("glow: soft marks the page, so the background has one faint glow", () => {
    expect(readFileSync(join(dist, "index.html"), "utf8")).toContain('data-glow="soft"');
  });
  it("motion: lively marks the page, so glows drift and cards glide in", () => {
    expect(readFileSync(join(dist, "index.html"), "utf8")).toContain('data-motion="lively"');
  });
  it("headings: puts a second font in the app, just for titles and big numbers", () => {
    const js = readFileSync(join(dist, readFileSync(join(dist, "index.html"), "utf8").match(/assets\/[^"]+\.js/)![0]), "utf8");
    expect(js).toContain("GlideHeadings");
    expect(js).toContain("fonts/Display.woff2");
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
  it("glide publish says how to put an app in Drop", async () => expect(await quiet(() => main(["publish"], tmp()))).toBe(0));
  it("an unknown command fails kindly", async () => expect(await quiet(() => main(["deploy"], tmp()))).toBe(1));
});

describe("glide add: plugins", () => {
  it("copies a plugin into plugins/, and its parts and actions work in the app", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    const app = join(dir, "a");
    expect(await quiet(() => main(["add", "confetti"], app))).toBe(0);
    expect(await quiet(() => main(["add", "cards"], app))).toBe(0);
    expect(existsSync(join(app, "plugins", "confetti", "confetti.js"))).toBe(true);
    expect(glideFiles(app).slice(0, 2)).toEqual(["plugins/cards/cards.glide", "plugins/confetti/confetti.glide"]);
    writeFileSync(join(app, "screens", "Home.glide"), 'Screen(Home)\n  Stat(8, "glasses today")\n  Button("Done") → Confetti\n');
    const b = buildProject(app);
    expect(b.problems.filter((p) => p.level === "error")).toEqual([]);
    expect(b.code).toContain('import $action0 from "glide-file:plugins/confetti/confetti.js";');
  });
  it("your own parts in parts/ work in every screen, and mistakes name their file", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    const app = join(dir, "a");
    mkdirSync(join(app, "parts"));
    writeFileSync(join(app, "parts", "Hello.glide"), 'Part(Hello, who)\n  Title("Hi " who)\n');
    writeFileSync(join(app, "screens", "Home.glide"), 'Screen(Home)\n  Hello\n');
    expect(buildProject(app).problems[0]!.message).toBe("screens/Home.glide, line 2: Hello needs a who, like Hello(who).");
  });
  it("glide add says when a newer version of a plugin is out", async () => {
    const app = tmp();
    mkdirSync(join(app, "screens"));
    const said: string[] = [], log = console.log;
    console.log = (...a: unknown[]) => { said.push(a.join(" ")); };
    try {
      expect(await main(["add", "listen"], app)).toBe(0);
      said.length = 0;
      expect(await main(["add", "listen"], app)).toBe(0);
      expect(said.join("\n")).not.toContain("is out");
      const file = join(app, "plugins", "listen", "listen.glide");
      writeFileSync(file, readFileSync(file, "utf8").replace(/Version \d+(\.\d+)*/, "Version 0.9"));
      expect(await main(["add", "listen"], app)).toBe(0);
      expect(said.join("\n")).toMatch(/Yours is version 0\.9, and version \d+\.\d+ is out/);
    } finally { console.log = log; }
  });
  it("an unknown plugin lists the ones there are", async () => {
    const said: string[] = [];
    const log = console.log; console.log = (s: string) => said.push(s);
    try { expect(await main(["add", "rockets"], tmp())).toBe(1); } finally { console.log = log; }
    expect(said.join("\n")).toContain("calendar, cards, confetti, listen, location, print, share, speak");
  });
  it("every plugin says what it does, and the lines it shows work", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    const app = join(dir, "a");
    const all = ["calendar", "listen", "location", "print", "speak"];
    for (const p of all) {
      expect(await quiet(() => main(["add", p], app))).toBe(0);
      expect(readFileSync(join(app, "plugins", p, `${p}.glide`), "utf8")).toMatch(new RegExp(`^-- ${p}: `, "i"));
    }
    writeFileSync(join(app, "screens", "Home.glide"), `place is empty
note is ""
Screen(Home)
  Button("Where am I?") → place is Location
  Link("See it on a map", to: place.map)
  Button("Speak a note") → note is Listen then: Speak(note)
  Button("Stop") → Speak("")
  Button("Print") → Print
  Button("Add to my calendar") → Calendar("Party", on: "31 December", at: "9pm", place: "Lagos")
`);
    expect(buildProject(app).problems.filter((p) => p.level === "error")).toEqual([]);
  });
});

describe("The Calendar plugin", () => {
  const now = new Date(2026, 11, 24, 15, 0);
  const event = async (name: string, details: object) => (await import("../plugins/calendar/calendar.js" as string)).eventFile(name, details, now) as string;
  it("reads days and times the way people write them", async () => {
    const starts = async (d: object) => /DTSTART[^:]*:(\S+)/.exec(await event("Party", d))![1];
    expect(await starts({ on: "31 December", at: "9pm" })).toBe("20261231T210000");
    expect(await starts({ on: "December 31st, 2027", at: "21:30" })).toBe("20271231T213000");
    expect(await starts({ on: "2026-12-31", at: "12am" })).toBe("20261231T000000");
    expect(await starts({ on: "tomorrow" })).toBe("20261225");
    expect(await starts({ on: "3 Jan" })).toBe("20270103"); // already gone this year: the next one
    expect(await starts({})).toBe("20261224");
  });
  it("an event late at night ends the next day", async () => {
    expect(await event("Party", { on: "31 December", at: "11:30pm" })).toContain("DTEND:20270101T003000");
  });
  it("keeps names whole and can't be tricked into adding lines", async () => {
    const e = await event("Tea, cake; fun\nBEGIN:VALARM", { place: "Lagos, Yaba" });
    expect(e).toContain("SUMMARY:Tea\\, cake\\; fun\\nBEGIN:VALARM\r\n");
    expect(e).toContain("LOCATION:Lagos\\, Yaba\r\n");
  });
  it("says which day or time it can't read", async () => {
    await expect(event("Party", { on: "31 February" })).rejects.toThrow(`I can't read the day "31 February"`);
    await expect(event("Party", { at: "late" })).rejects.toThrow(`I can't read the time "late"`);
  });
});

describe("glide ai", () => {
  it("a new app comes with the guide, and CLAUDE.md points to it", async () => {
    const dir = tmp();
    await quiet(() => create("a", dir));
    expect(readFileSync(join(dir, "a", "AGENTS.md"), "utf8")).toContain("# Writing Glide");
    expect(readFileSync(join(dir, "a", "CLAUDE.md"), "utf8")).toBe("@AGENTS.md\n");
  });
  it("adds the guide to an older app and keeps what people wrote, however often it runs", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "app.glide"), 'name: "Old"\n');
    writeFileSync(join(dir, "AGENTS.md"), "My own rules\n");
    writeFileSync(join(dir, "CLAUDE.md"), "My own notes\n");
    expect(await quiet(() => ai(dir))).toBe(0);
    writeFileSync(join(dir, "AGENTS.md"), readFileSync(join(dir, "AGENTS.md"), "utf8").replace("# Writing Glide", "# An older guide") + "\nMore of mine\n");
    await quiet(() => ai(dir));
    const agents = readFileSync(join(dir, "AGENTS.md"), "utf8");
    expect(agents).toMatch(/^My own rules\n/);
    expect(agents).toMatch(/More of mine\n$/);
    expect(agents.split("# Writing Glide").length).toBe(2);
    expect(agents).not.toContain("An older guide");
    expect(readFileSync(join(dir, "CLAUDE.md"), "utf8")).toBe("My own notes\n\n@AGENTS.md\n");
  });
  it("building after a Glide update brings the guide up to date, even when the app has a mistake, and keeps people's notes", async () => {
    const dir = tmp(), app = join(dir, "a"), file = join(app, "AGENTS.md");
    await quiet(() => create("a", dir));
    const now = readFileSync(file, "utf8");
    writeFileSync(file, "Mine\n\n" + now.replace(/start \d+\.\d+\.\d+/, "start 0.0.9").replace("# Writing Glide", "# An older guide"));
    writeFileSync(join(app, "CLAUDE.md"), "My notes\n\n@AGENTS.md\n");
    writeFileSync(join(app, "screens", "Home.glide"), "Screen(Home)\n  Text(nothingHere)\n");
    expect(await quiet(() => build(app))).toBe(1);
    expect(readFileSync(file, "utf8")).toBe("Mine\n\n" + now);
    expect(readFileSync(join(app, "CLAUDE.md"), "utf8")).toBe("My notes\n\n@AGENTS.md\n");
  });
  it("leaves the guide alone when it is current, from a newer Glide, or was never there", async () => {
    const dir = tmp(), file = join(dir, "AGENTS.md");
    await quiet(async () => refreshAiGuide(dir));
    expect(readdirSync(dir)).toEqual([]);
    writeFileSync(file, "Only my own rules\n");
    await quiet(async () => refreshAiGuide(dir));
    expect(readFileSync(file, "utf8")).toBe("Only my own rules\n");
    await quiet(async () => writeAiGuide(dir));
    const now = readFileSync(file, "utf8").replace("# Writing Glide", "# Edited");
    for (const guide of [now, now.replace(/start \d+\.\d+\.\d+/, "start 99.10.0")]) {
      writeFileSync(file, guide);
      await quiet(async () => refreshAiGuide(dir));
      expect(readFileSync(file, "utf8")).toBe(guide);
    }
  });
  it("does nothing in a folder that isn't a Glide app", async () => {
    const dir = tmp();
    expect(await quiet(() => ai(dir))).toBe(1);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("a newer Glide", () => {
  const npm = (body: unknown, status = 200) => { const asked: string[] = []; return { asked, ask: (async (url: string) => { asked.push(url); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch }; };
  const heard = async (dir: string, ask: typeof fetch, env = {}) => {
    const said: string[] = [], log = console.log; console.log = (s: string) => said.push(s);
    try { await newerGlide(dir, ask, env); } finally { console.log = log; }
    return said.join("\n");
  };
  it("is mentioned with how to get it, once a day", async () => {
    const dir = tmp(), { ask, asked } = npm({ version: "99.0.0" });
    expect(await heard(dir, ask)).toMatch(/A newer Glide is out \(99\.0\.0\).*npm install @glide-dev\/cli@latest/);
    expect(await heard(dir, ask)).toBe("");
    expect(asked).toEqual(["https://registry.npmjs.org/@glide-dev/cli/latest"]);
    writeFileSync(join(dir, ".glide", "update-asked"), "yesterday");
    expect(await heard(dir, ask)).toContain("99.0.0");
  });
  it("is not mentioned when this one is the latest, or the answer makes no sense", async () => {
    const mine = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")).version;
    for (const v of [mine, "0.0.1", "99.0.0-beta.1", "99.0.0\u001b[2J", 99, undefined]) expect(await heard(tmp(), npm({ version: v }).ask)).toBe("");
    expect(await heard(tmp(), npm({ version: "99.0.0" }, 500).ask)).toBe("");
  });
  it("says nothing offline, and tries again next time", async () => {
    const dir = tmp();
    expect(await heard(dir, (async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBe("");
    expect(await heard(dir, npm({ version: "99.0.0" }).ask)).toContain("99.0.0");
  });
  it("doesn't go online at all when it is switched off, or on a build server", async () => {
    const { ask, asked } = npm({ version: "99.0.0" });
    for (const env of [{ GLIDE_UPDATES: "off" }, { CI: "true" }]) expect(await heard(tmp(), ask, env)).toBe("");
    expect(asked).toEqual([]);
  });
});

describe("color:", () => {
  it("takes a name or a hex, and nothing for anything else", () => {
    expect(ownColor("blue")).toContain("--g-accent:#4DA3FF");
    expect(ownColor("#7C5CFF")).toContain("--g-accent:#7C5CFF");
    expect(ownColor(undefined)).toBe(""); expect(ownColor("</style>")).toBe("");
  });
  it("puts dark words on a light color", () => expect(ownColor("#F0B429")).toMatch(/--g-on-accent:rgb\(38 29 7\)/));
});

describe("the phone's status bar", () => {
  it("matches the page: one color for dark or light, and both for auto", () => {
    expect(statusBar("dark")).toBe('<meta name="theme-color" content="#0A0A0F">');
    expect(statusBar("light")).toContain("#F6F6FA");
    expect(statusBar("auto")).toBe('<meta name="theme-color" content="#F6F6FA" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0A0A0F" media="(prefers-color-scheme: dark)">');
  });
});
