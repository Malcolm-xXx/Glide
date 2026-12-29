import { describe, it, expect } from "vitest";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, compile, pages } from "@glide-dev/flash";
import { addPages } from "../src/pages";

const app = `name: "Snacks & Co"
about: "All the snacks."
address: "https://snacks.test"
welcome: Hello
Nav(top, Home → /, My Snacks → /my-snacks)
Screen(Hello)
  Title("Hi")
Screen(Home, title: "Snacks, sorted")
  Title(site.title | "Find a snack")
  Card
    Text("Crisps <and> more")
    Text("Nothing here") if snacks is empty
Screen(MySnacks, about: "The ones you kept.")
  Title("Kept")
Screen(Snack[snack])
  Title(snack.name)
`;
const html = `<html><head>\n  <title>Snacks &#38; Co</title>\n  <link rel="icon" href="./logo.png">\n  <meta name="description" content="All the snacks.">\n</head>\n<body><div id="app"></div><script src="./assets/a.js"></script></body></html>`;
const made = (settings: Record<string, string>, before: Record<string, string> = {}, folder?: string) => {
  const dist = mkdtempSync(join(tmpdir(), "glide-pages-"));
  for (const [f, t] of Object.entries({ "index.html": html, ...before })) writeFileSync(join(dist, f), t);
  addPages(dist, pages(check(app).program!), settings, folder);
  return { has: (f: string) => existsSync(join(dist, f)), read: (f: string) => readFileSync(join(dist, f), "utf8") };
};
const settings = { name: "Snacks & Co", address: "https://snacks.test/" };

describe("address: gives every screen a page", () => {
  it("each with its own title, line, address and words", () => {
    const { read } = made(settings);
    const home = read("index.html"), mine = read("my-snacks.html");
    expect(home).toContain("<title>Snacks, sorted</title>");
    expect(home).toContain('<link rel="canonical" href="https://snacks.test/">');
    expect(JSON.parse(/ld\+json">(.*?)<\/script>/.exec(home)![1]!)).toMatchObject({ "@type": "WebSite", name: "Snacks & Co", alternateName: "snacks.test", url: "https://snacks.test/" });
    expect(mine).not.toContain("ld+json");
    expect(home).toContain("<h1>Find a snack</h1>");
    expect(home).toContain("Crisps &#60;and&#62; more");
    expect(home).not.toContain("Nothing here"); // only shows sometimes
    expect(home).toContain('<a href="/my-snacks">');
    expect(mine).toContain("<title>My Snacks · Snacks &#38; Co</title>");
    expect(mine).toContain('<link rel="canonical" href="https://snacks.test/my-snacks">');
    expect(mine.match(/name="description"/g)).toHaveLength(1);
    expect(mine).toContain('content="The ones you kept."');
  });
  it("lists them, without the welcome or a screen that needs a value", () => {
    const { read, has } = made(settings);
    expect(read("sitemap.xml").match(/<loc>[^<]+/g)).toEqual(["<loc>https://snacks.test/", "<loc>https://snacks.test/my-snacks"]);
    expect(read("robots.txt")).toContain("Sitemap: https://snacks.test/sitemap.xml");
    expect(has("snack.html")).toBe(false);
  });
  it("has a not-found page that still opens the app from any depth", () => {
    const page = made(settings).read("404.html");
    expect(page).toContain("noindex");
    expect(page).toContain('src="/assets/a.js"');
  });
  it("in a folder of its web host, links and files are asked for from that folder", () => {
    const { has, read } = made({ name: "Snacks" }, {}, "/water"); // GitHub: no address: needed
    expect(read("404.html")).toContain('src="/water/assets/a.js"'); expect(has("sitemap.xml")).toBe(false);
    const mine = made({ ...settings, address: "https://ada.test/water" });
    expect(mine.read("404.html")).toContain('src="/water/assets/a.js"'); expect(mine.read("index.html")).toContain('href="/water/my-snacks"');
  });
  it("keeps your own files, and makes nothing without an address", () => {
    expect(made(settings, { "robots.txt": "mine" }).read("robots.txt")).toBe("mine");
    const none = made({ name: "Snacks" });
    expect(none.has("sitemap.xml")).toBe(false);
    expect(none.read("index.html")).toBe(html);
  });
  it("explains a wrong address or title", () => {
    const say = (code: string) => check(code).problems.map((p) => p.message).join();
    expect(say('address: "snacks.test"\nScreen(Home)\n  Title("Hi")')).toContain("https://");
    expect(say('count is 1\nScreen(Home, title: count)\n  Title("Hi")')).toContain("plain words in quotes");
    expect(say(app.replace("site.title | ", "").replace(/^ .*snacks is empty\n/m, "").replace("My Snacks →", "Kept →"))).not.toContain("I don't know");
  });
  it("tells the running app its titles, only when they're wanted", () => {
    expect(compile('Screen(Home, title: "Hey")\n  Title("Hi")').code).toContain('titles: {"Home":"Hey"}');
    expect(pages(check(app).program!).map((p) => p.name)).not.toContain("Hello");
    expect(compile(app.replace("snacks is empty", 'site is "x"').replace("site.title | ", "").replace("welcome:", 'site is ""\nsnack is ""\nwelcome:').replace("Screen(Snack[snack])\n  Title(snack.name)", "")).code).toContain('"Hello":"Snacks, sorted"');
    expect(compile('Screen(Home)\n  Title("Hi")').code).not.toContain("titles:");
  });
});
