// What makes a Glide app installable and work offline, made for you by glide build:
// manifest.json, the ◈ icons, and a service worker. You never write these.

import { writeFileSync, readdirSync, statSync, readFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { deflateSync, crc32 } from "node:zlib";

export const COLORS = { background: "#0A0A0F", accent: "#00C9A7" };

// ── The ◈ icon, drawn pixel by pixel into a PNG (no image tools needed) ──
function png(size: number, pixel: (x: number, y: number) => [number, number, number]): Buffer {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // no filter on this row
    for (let x = 0; x < size; x++) raw.set(pixel(x, y), y * (size * 3 + 1) + 1 + x * 3);
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4);
  head[8] = 8; head[9] = 2; // 8-bit color, RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A dark square with the teal ◈: a diamond outline around a solid diamond. Safe for round masks. */
export function icon(size: number): Buffer {
  const bg = rgb(COLORS.background), fg = rgb(COLORS.accent);
  const c = (size - 1) / 2;
  return png(size, (x, y) => {
    const d = (Math.abs(x - c) + Math.abs(y - c)) / size; // distance from the middle, diamond-shaped
    return (d > 0.27 && d < 0.33) || d < 0.15 ? fg : bg;
  });
}

/** How big a picture is, read from the start of a .png, .jpg or .webp file. */
export function pictureSize(b: Buffer): { width: number; height: number; type: string } | null {
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), type: "image/png" };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1]!;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
        return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5), type: "image/jpeg" };
      i += 2 + b.readUInt16BE(i + 2);
    }
    return null;
  }
  if (b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), type: "image/webp" };
    if (kind === "VP8L") { const v = b.readUInt32LE(21); return { width: 1 + (v & 0x3fff), height: 1 + ((v >> 14) & 0x3fff), type: "image/webp" }; }
    if (kind === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, type: "image/webp" };
  }
  return null;
}

type Picture = { src: string; sizes: string; type: string; form_factor?: "wide" | "narrow"; purpose?: string };

/** The app's own logo (icon: "logo.png" in app.glide), if it's there and is a picture. */
export function ownIcon(root: string, settings: Record<string, string>): Picture | null {
  const file = settings.icon && join(root, settings.icon.split("?")[0]!);
  if (!file || !existsSync(file)) return null;
  const s = pictureSize(readFileSync(file));
  return s ? { src: settings.icon!, sizes: `${s.width}x${s.height}`, type: s.type, purpose: "any" } : null;
}

/** Every picture in the screenshots folder, in name order: phones show them before installing. */
export function screenshots(root: string): Picture[] {
  const dir = join(root, "screenshots");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort().flatMap((f) => {
    const s = /\.(png|jpe?g|webp)$/i.test(f) ? pictureSize(readFileSync(join(dir, f))) : null;
    return s ? [{ src: `screenshots/${f}`, sizes: `${s.width}x${s.height}`, type: s.type, form_factor: s.width > s.height ? "wide" as const : "narrow" as const }] : [];
  });
}

/** manifest.json. `root` is where the app's pictures are (dist when building), to find its icon and screenshots. */
export function manifest(settings: Record<string, string>, root?: string) {
  const name = settings.name || "My Glide App";
  const own = root ? ownIcon(root, settings) : null;
  const shots = root ? screenshots(root) : [];
  const light = settings.theme === "light";
  return {
    name, short_name: name.length > 12 ? name.split(/\s+/)[0]!.slice(0, 12) : name,
    // id: the app's lasting name to the browser, so a store can install it from another site with navigator.install
    id: "./", start_url: "./", scope: "./", display: "standalone",
    background_color: light ? "#F5F5FA" : COLORS.background, theme_color: light ? "#F5F5FA" : COLORS.background,
    ...(settings.about ? { description: settings.about } : {}),
    icons: own ? [own] : [
      { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
    ...(shots.length ? { screenshots: shots } : {}),
  };
}

/** While a web host switches to a new version, it can answer with the app's page in place of a new file. A browser may keep
 *  that wrong answer for hours, and the app stays blank. So when the app's code or looks can't be read, this asks for them
 *  again, past anything kept, and opens the page once more: at once, then after 2, 4, 8, 16 and 32 seconds, and never while there's no internet. */
export const TRY_AGAIN = `addEventListener("error",function(e){
  var t=e.target,u=t&&(t.tagName==="SCRIPT"?t.src:t.tagName==="LINK"&&t.rel==="stylesheet"?t.href:"");
  if(!u||u.indexOf(location.origin+"/")!==0)return;
  var k="glide-again "+u,n;
  try{n=+sessionStorage.getItem(k)||0;if(n>5)return;sessionStorage.setItem(k,n+1)}catch(x){return}
  setTimeout(function(){
    var drop=window.caches?caches.keys().then(function(a){return Promise.all(a.map(function(c){return caches.open(c).then(function(o){return o.delete(u)})}))}).catch(function(){}):Promise.resolve();
    drop.then(function(){return fetch(u,{cache:"reload"})}).then(function(){location.reload()},function(){try{sessionStorage.setItem(k,n)}catch(x){}});
  },n?1000*Math.pow(2,n):0);
},true);`;

/** The service worker: the app's own files come from the cache first (works offline);
 *  anything else (your Data) tries the internet first and falls back to the last copy.
 *  Data asked for with someone's sign-in is never kept. */
export function serviceWorker(files: string[], version: string) {
  return `// Made by glide build. Don't edit: it is rewritten on every build.
const CACHE = "glide-${version}";
const SHELL = ${JSON.stringify(["./", ...files.map((f) => "./" + f)])};
// A web page in place of a picture or the code is a wrong answer (the host is still switching versions): never keep it.
const right = (path, res) => res.ok && (/(\\/|\\.html?)$/.test(path) || !(res.headers.get("content-type") || "").includes("text/html"));
const file = async (path) => {
  let res = path === "./" ? await fetch(path, { cache: "reload" }) : await fetch(path);
  if (!right(path, res)) res = await fetch(path, { cache: "reload" });
  if (!right(path, res)) throw new Error("Not ready yet: " + path); // the browser tries again on the next visit
  return res;
};
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map(async (path) => c.put(path, await file(path))))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  // Data asked for with someone's sign-in is theirs alone: it always comes from the internet, and no copy is kept,
  // so the next person on this phone can never see it.
  if (req.headers.has("authorization")) return;
  const url = new URL(req.url);
  const mine = url.origin === location.origin;
  if (req.mode === "navigate") { // opening the app: the cached page, even offline
    e.respondWith(fetch(req).catch(() => caches.match("./", { ignoreSearch: true })));
    return;
  }
  if (mine) { // the app's own files: cache first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (right(url.pathname, res)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })));
    return;
  }
  // Other data from the internet: network first, the last copy when offline (unless the server asks for no copies)
  const keep = (res) => res.ok && !/no-store|private/i.test(res.headers.get("cache-control") || "");
  e.respondWith(fetch(req).then((res) => { if (keep(res)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then((hit) => hit || Response.error())));
});
`;
}

function walk(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p, root) : [relative(root, p).split("\\").join("/")];
  });
}

/** Add the PWA files to a finished build in `dist`. Returns the files written. */
export function addPwa(dist: string, settings: Record<string, string>): string[] {
  writeFileSync(join(dist, "manifest.json"), JSON.stringify(manifest(settings, dist), null, 2));
  // The ◈ icons stay as a fallback even with your own logo: the page points at yours.
  writeFileSync(join(dist, "icon-192.png"), icon(192));
  writeFileSync(join(dist, "icon-512.png"), icon(512));
  // _headers and _redirects are notes for the web host (Cloudflare, Netlify). It never serves them, so asking for them would stop the offline copy.
  const files = walk(dist).filter((f) => !["sw.js", "index.html", "_headers", "_redirects"].includes(f));
  const version = Date.now().toString(36);
  writeFileSync(join(dist, "sw.js"), serviceWorker(files, version));
  return ["manifest.json", "icon-192.png", "icon-512.png", "sw.js"];
}
