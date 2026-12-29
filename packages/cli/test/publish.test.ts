import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publish, webName, wholeDomain, type Outside, type Ran } from "../src/publish";

const same = (s: string) => s;
/** Pretend web hosts, so no test ever goes online. */
function world(o: { signedIn?: boolean; accounts?: string[]; sites?: Record<string, string>; answer?: string | null; node?: string; fail?: Record<string, Partial<Ran>>; leads?: boolean; opens?: boolean; given?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "glide-publish-"));
  writeFileSync(join(dir, "app.glide"), 'name: "My Water"\n');
  const sites = { ...o.sites }; const ran: string[] = []; const tools = new Set<string>(); const words: string[] = []; let signedIn = o.signedIn ?? true; let builds = 0; let asked = 0;
  const ok = (out = ""): Ran => ({ code: 0, out, err: "" });
  const out: Outside = {
    node: o.node ?? "24.0.0",
    ask: async () => { asked++; return o.answer === undefined ? "" : o.answer; },
    leads: async () => o.leads ?? false, wait: async () => {}, answers: async () => o.opens ?? false,
    tool: async (tool, args) => {
      const line = args.join(" "); ran.push(line); tools.add(tool.split("@")[0]!);
      for (const [k, v] of Object.entries(o.fail ?? {})) if (line.startsWith(k)) return { code: 1, out: "", err: "", ...v };
      if (tool.startsWith("netlify")) {
        if (args[0] === "api") return signedIn ? ok(JSON.stringify((o.accounts ?? ["Me"]).map((name) => ({ slug: name.toLowerCase(), name })))) : { code: 1, out: "", err: " ›   JSONHTTPError: Unauthorized" };
        if (args[0] === "sites:list") return ok(Object.keys(sites).length ? JSON.stringify(Object.entries(sites).map(([name, d]) => ({ id: `id-${name}`, name, custom_domain: d || null, domain_aliases: [] }))) : "");
        if (args[0] === "sites:create") { const name = o.given ?? args[1]!.slice(7); sites[name] = ""; return ok(JSON.stringify({ id: `id-${name}`, name })); }
      }
      if (tool.startsWith("vercel")) {
        if (args[0] === "whoami") return signedIn ? ok('{"username":"ada"}') : { code: 1, out: '{\n  "loggedIn": false\n}', err: "" };
        if (args[1] === "ls") return ok(JSON.stringify({ projects: Object.keys(sites).map((name) => ({ name })) }));
        if (args[1] === "create") { sites[args[2]!] = ""; return ok(); }
        if (args[0] === "deploy") return ok(JSON.stringify({ url: "https://x.vercel.app", productionUrl: `https://${o.given ?? `${Object.keys(sites).at(-1)}.vercel.app`}` }));
      }
      if (args[0] === "whoami") return signedIn ? ok(JSON.stringify({ loggedIn: true, accounts: (o.accounts ?? ["Me"]).map((name, i) => ({ id: `id${i + 1}`, name })) })) : { code: 1, out: '{"loggedIn":false}', err: "" };
      if (args[0] === "login") { signedIn = true; return ok(); }
      if (args[2] === "list") return ok(JSON.stringify(Object.entries(sites).map(([n, d]) => ({ "Project Name": n, "Project Domains": d }))));
      if (args[2] === "create") { sites[args[3]!] = `${args[3]}-7ab.pages.dev`; return ok(); }
      return ok();
    },
  };
  const go = async (...args: string[]) => { words.length = 0; ran.length = 0;
    return publish(dir, args, async () => { builds++; return 0; }, { say: (s = "") => { words.push(s); }, teal: same, red: same, amber: same }, out); };
  return { dir, sites, ran, tools, go, said: () => words.join("\n"), builds: () => builds, asked: () => asked };
}

describe("glide publish", () => {
  const had = process.env.CLOUDFLARE_ACCOUNT_ID;
  beforeEach(() => { delete process.env.CLOUDFLARE_ACCOUNT_ID; });
  afterEach(() => { if (had) process.env.CLOUDFLARE_ACCOUNT_ID = had; else delete process.env.CLOUDFLARE_ACCOUNT_ID; });

  it("the first time: builds, signs in, makes a place, sends the app and says the address", async () => {
    const w = world({ signedIn: false });
    expect(await w.go()).toBe(0);
    expect(w.ran.map((r) => r.split(" --")[0])).toEqual(["whoami", "login", "whoami", "pages project list", "pages project create my-water", "pages project list", "pages deploy dist"]);
    expect(w.said()).toContain("Your app is online: https://my-water-7ab.pages.dev");
    expect(JSON.parse(readFileSync(join(w.dir, "publish.json"), "utf8"))).toMatchObject({ name: "my-water", address: "my-water-7ab.pages.dev" });
  });
  it("after that: same line, same address, no questions", async () => {
    const w = world();
    await w.go(); await w.go();
    expect(w.asked()).toBe(1);
    expect(w.builds()).toBe(2);
    expect(w.ran.some((r) => r.includes("create"))).toBe(false);
    expect(w.ran.at(-1)).toContain("--project-name=my-water ");
    expect(w.said()).toContain("https://my-water-7ab.pages.dev");
    expect(w.said()).not.toContain("brand new");
  });
  it("never goes on top of a website they already have", async () => {
    const w = world({ sites: { "my-water": "my-water.pages.dev", "my-water-2": "x.pages.dev" } });
    expect(await w.go()).toBe(0);
    expect(w.ran.at(-1)).toContain("--project-name=my-water-3 ");
  });
  it("sends nothing when nobody is there to say yes, unless --yes", async () => {
    const w = world({ answer: null });
    expect(await w.go()).toBe(1);
    expect(w.ran).toEqual([]);
    expect(await w.go("--yes")).toBe(0);
  });
  it("sends nothing when the app has a mistake", async () => {
    const w = world(); const ran: string[] = [];
    const code = await publish(w.dir, [], async () => 1, { say: () => {}, teal: same, red: same, amber: same }, { node: "24.0.0", ask: async () => "", leads: async () => false, answers: async () => false, tool: async (_, a) => { ran.push(a[0]!); return { code: 0, out: "", err: "" }; } });
    expect([code, ran]).toEqual([1, []]);
  });
  it("says so when Node is too old for the host, before it sends anything", async () => {
    const w = world({ node: "22.18.0" });
    expect(await w.go()).toBe(1);
    expect(w.ran).toEqual([]);
    expect(w.said()).toContain("nodejs.org");
    expect(await world({ node: "22.18.0" }).go("netlify")).toBe(0);
    expect(await world({ node: "22.19.0" }).go()).toBe(0);
  });
  it("no internet, an email to confirm, and anything else each get plain words", async () => {
    const net = world({ fail: { whoami: { err: "npm error code ENOTFOUND" } } });
    expect(await net.go()).toBe(1); expect(net.said()).toContain("can't reach the internet");
    const mail = world({ fail: { "pages project create": { err: "Please verify your email address" } } });
    expect(await mail.go()).toBe(1); expect(mail.said()).toContain("sent you an email");
    expect(existsSync(join(mail.dir, "publish.json"))).toBe(false);
    const other = world({ fail: { "pages deploy": { err: "\x1b[31m✘ [ERROR] The file is too big\x1b[0m\nnoise" } } });
    expect(await other.go()).toBe(1); expect(other.said()).toContain("The file is too big"); expect(other.said()).not.toContain("noise");
  });
  it("signing in and stopping halfway sends nothing", async () => {
    const w = world({ signedIn: false, fail: { login: {} } });
    expect(await w.go()).toBe(1);
    expect(w.ran).toEqual(["whoami --json", "login"]);
  });
  it("more than one account: asks which", async () => {
    expect(await world({ accounts: ["Home", "Work"], answer: "9" }).go("cloudflare")).toBe(1);
    const w = world({ accounts: ["Home", "Work"], answer: "2" });
    expect(await w.go("cloudflare")).toBe(0);
    expect(process.env.CLOUDFLARE_ACCOUNT_ID).toBe("id2");
  });
  it("signed in to another account: says so and makes no second copy", async () => {
    const w = world(); await w.go(); delete w.sites["my-water"];
    expect(await w.go()).toBe(1);
    expect(w.said()).toContain("not in the Cloudflare account");
    expect(w.ran.some((r) => r.includes("create") || r.includes("deploy"))).toBe(false);
  });
});

describe("glide publish mywater.com", () => {
  it("wants the app online first, and a real domain", async () => {
    const w = world();
    expect(await w.go("mywater.com")).toBe(1); expect(w.said()).toContain("online first");
    for (const bad of ["water.", "a b.com", "x.com&dir"]) { expect(await w.go(bad)).toBe(1); expect(w.said()).toContain("glide publish mywater.com"); }
  });
  it("a www address: says the exact line to add", async () => {
    const w = world(); await w.go();
    expect(await w.go("https://www.mywater.com.ng/")).toBe(0);
    expect(w.said()).toContain("Type CNAME   Name www   Value my-water-7ab.pages.dev");
    expect(w.ran.some((r) => r.includes("deploy"))).toBe(false);
  });
  it("a whole domain: nameservers, a word about email, and the easier way", async () => {
    const w = world(); await w.go();
    await w.go("mywater.com");
    expect(w.said()).toContain("two nameservers"); expect(w.said()).toContain("www.mywater.com"); expect(w.said()).toContain("email");
  });
  it("run again, it checks", async () => {
    const w = world(); await w.go(); w.sites["my-water"] += ", www.mywater.com";
    await w.go("www.mywater.com"); expect(w.said()).toContain("doesn't open yet"); expect(w.said()).toContain("CNAME");
    const done = world({ opens: true }); await done.go(); done.sites["my-water"] += ", www.mywater.com";
    await done.go("www.mywater.com"); expect(done.said()).toContain("All done");
  });
  it("names and domains", () => {
    expect([webName("My Water!"), webName("Café 24"), webName("💧"), webName("-a-")]).toEqual(["my-water", "cafe-24", "my-app", "a"]);
    expect(["mywater.com", "mywater.com.ng", "www.mywater.com", "mywater.co.uk"].map(wholeDomain)).toEqual([true, true, false, true]);
  });
});

describe("glide publish on another web host", () => {
  const kept = (dir: string) => JSON.parse(readFileSync(join(dir, "publish.json"), "utf8"));

  it("asks where it goes, and says what each one costs", async () => {
    const w = world({ answer: "2", opens: true });
    expect(await w.go()).toBe(0);
    for (const s of ["1. Cloudflare", "2. Netlify", "3. Vercel", "4. GitHub", "5. Do it myself", "20 updates a month", "don't make money"]) expect(w.said()).toContain(s);
    expect([...w.tools]).toEqual(["netlify-cli"]);
    expect(kept(w.dir)).toMatchObject({ host: "netlify", name: "my-water", address: "my-water.netlify.app", id: "id-my-water" });
    expect(w.said()).toContain("Your app is online: https://my-water.netlify.app");
    await w.go();
    expect(w.asked()).toBe(1);
    expect(w.ran).toEqual(["api listAccountsForUser", "sites:list --json", "deploy --dir=dist --no-build --prod --site=id-my-water --message=glide-publish --json"]);
  });
  it("a number that isn't there sends nothing", async () => {
    const w = world({ answer: "7" });
    expect(await w.go()).toBe(1); expect(w.ran).toEqual([]); expect(w.said()).toContain("type a number from 1 to 5");
  });
  it("Netlify: signs in, uses the name it gives, and says when only they can open it", async () => {
    const w = world({ signedIn: false, given: "my-water-9f2c" });
    expect(await w.go("netlify")).toBe(0);
    expect(w.ran.map((r) => r.split(" ")[0])).toEqual(["api", "login", "api", "sites:list", "sites:create", "deploy"]);
    expect(kept(w.dir).address).toBe("my-water-9f2c.netlify.app");
    expect(w.said()).toContain("app.netlify.com/projects/my-water-9f2c, press the share button at the top, then Public. Then scroll down in that box and press Make public");
  });
  it("Netlify: more than one account is asked about once", async () => {
    const w = world({ accounts: ["Home", "Work"], answer: "2" });
    await w.go();
    expect(w.ran.some((r) => r.includes("--account-slug=work"))).toBe(true);
    const before = w.asked(); await w.go(); expect(w.asked()).toBe(before);
  });
  it("Vercel: never on top of another app, and keeps the address it is given", async () => {
    const w = world({ signedIn: false, sites: { "my-water": "" }, given: "my-water-2-ada.vercel.app", opens: true });
    expect(await w.go("vercel")).toBe(0);
    expect(w.ran.map((r) => r.split(" --")[0])).toEqual(["whoami", "login", "whoami", "project ls", "project create my-water-2", "deploy dist"]);
    expect(kept(w.dir)).toMatchObject({ host: "vercel", name: "my-water-2", address: "my-water-2-ada.vercel.app" });
    expect(w.said()).not.toContain("One more thing");
  });
  it("every address opens the app: adds the page for it where the host needs one, and keeps your own", async () => {
    for (const [answer, has] of [["1", false], ["2", true], ["3", true], ["5", true]] as const) {
      const w = world({ answer }), page = join(w.dir, "dist", "404.html"); mkdirSync(join(w.dir, "dist")); writeFileSync(join(w.dir, "dist", "index.html"), '<title>W</title><script src="./assets/a.js"></script>');
      await w.go(); expect(existsSync(page)).toBe(has);
      if (has) { expect(readFileSync(page, "utf8")).toContain('src="/assets/a.js"'); writeFileSync(page, "mine"); await w.go(); expect(readFileSync(page, "utf8")).toBe("mine"); }
    }
  });
  it("Vercel: is told how to find the app's other pages", async () => {
    const w = world(); mkdirSync(join(w.dir, "dist")); writeFileSync(join(w.dir, "dist", "index.html"), "");
    writeFileSync(join(w.dir, "dist", "about.html"), "");
    await w.go("vercel"); expect(JSON.parse(readFileSync(join(w.dir, "dist", "vercel.json"), "utf8"))).toEqual({ cleanUrls: true });
  });
  it("do it myself: builds, says what to do, and touches nothing online", async () => {
    for (const [w, a] of [[world({ answer: "5" }), []], [world({ node: "20.0.0" }), ["me"]]] as const) {
      expect(await w.go(...a)).toBe(0);
      expect([w.builds(), w.ran, existsSync(join(w.dir, "publish.json"))]).toEqual([1, [], false]);
      expect(w.said()).toContain("index.html goes at the top");
    }
  });
  it("moving to another host asks first, and says the old address stays", async () => {
    const w = world(); await w.go();
    expect(await w.go("vercel")).toBe(1);
    expect(w.said()).toContain("The old one stays online"); expect(w.ran).toEqual([]); expect(kept(w.dir).host).toBe("cloudflare");
    expect(await w.go("vercel", "--yes")).toBe(0); expect(kept(w.dir).host).toBe("vercel");
  });
  it("an app from before there was a choice stays where it is", async () => {
    const w = world({ sites: { "my-water": "my-water.pages.dev" } });
    writeFileSync(join(w.dir, "publish.json"), '{"name":"my-water","address":"my-water.pages.dev"}');
    expect(await w.go()).toBe(0); expect([...w.tools]).toEqual(["wrangler"]); expect(w.asked()).toBe(0);
  });
  it("a host it doesn't know, and words that could harm a command line, go nowhere", async () => {
    const w = world(); expect(await w.go("mars")).toBe(1); expect(w.said()).toContain("glide publish netlify"); expect(w.ran).toEqual([]);
    expect(await w.go("netlify", "mywater.com")).toBe(1); expect(w.said()).toContain("One word at a time"); expect(w.ran).toEqual([]);
    writeFileSync(join(w.dir, "publish.json"), '{"host":"netlify","name":"x","address":"x.netlify.app","id":"a & b"}');
    await w.go("--yes"); expect(w.ran.some((r) => r.includes("&"))).toBe(false);
  });
  it("own domains: each host's own steps", async () => {
    const n = world({ answer: "2" }); await n.go(); await n.go("www.mywater.com");
    expect(n.said()).toContain("domain-management"); expect(n.said()).toContain("Type CNAME   Name www   Value my-water.netlify.app");
    await n.go("mywater.com"); expect(n.said()).toContain("Type A   Name @   Value 75.2.60.5");
    const v = world({ answer: "3" }); await v.go(); await v.go("www.mywater.com"); expect(v.said()).toContain("Press Add Domain");
    expect(v.ran.some((r) => r.startsWith("deploy"))).toBe(false);
  });
});

describe("glide publish github", () => {
  const on = (dir: string, url: string) => { mkdirSync(join(dir, ".git"), { recursive: true }); writeFileSync(join(dir, ".git", "config"), `[core]\n\tbare = false\n[remote "origin"]\n\turl = ${url}\n\tfetch = x\n`); };
  it("makes the file GitHub needs, keeps big and secret files home, and says what to press", async () => {
    for (const [w, a] of [[world({ answer: "4" }), []], [world({ node: "20.0.0" }), ["github"]]] as const) {
      writeFileSync(join(w.dir, ".gitignore"), "node_modules/");
      expect(await w.go(...a)).toBe(1); // Enter pressed, but it isn't on GitHub yet
      expect(readFileSync(join(w.dir, ".github/workflows/glide.yml"), "utf8")).toContain("GLIDE_FOLDER: ${{ steps.pages.outputs.base_path }}");
      expect(readFileSync(join(w.dir, ".gitignore"), "utf8")).toBe("node_modules/\ndist\n.glide\n.env\n");
      expect(w.said()).toContain("Everyone can read your app's code"); expect(w.said()).toContain("Add Local Repository"); expect(w.said()).toContain("can't see it on GitHub yet");
      expect(w.ran).toEqual([]); expect(existsSync(join(w.dir, "publish.json"))).toBe(false);
    }
  });
  it("on GitHub: gives the exact pages to open, and remembers the address", async () => {
    const w = world(); on(w.dir, "https://github.com/Ada-L/water.git"); await w.go("github");
    expect(w.said()).toContain("https://github.com/Ada-L/water/settings/pages"); expect(w.said()).toContain("/actions/workflows/glide.yml"); expect(w.said()).toContain("isn't online yet");
    expect(JSON.parse(readFileSync(join(w.dir, "publish.json"), "utf8"))).toEqual({ host: "github", name: "water", address: "ada-l.github.io/water" });
    await w.go("mywater.com"); expect(w.said()).toContain("Value 185.199.111.153"); await w.go("www.mywater.com"); expect(w.said()).toContain("Name www   Value ada-l.github.io");
  });
  it("already online: the same line says how to send a change; another host asks first", async () => {
    const w = world({ opens: true, answer: "yes" }); on(w.dir, "git@github.com:ada/ada.github.io.git"); expect(await w.go("github")).toBe(0);
    expect(w.said()).toContain("https://ada.github.io\n"); expect(await w.go()).toBe(0); expect(w.said()).toContain("Push origin"); expect(w.ran).toEqual([]);
    expect(await w.go("netlify")).toBe(0); expect(w.said()).toContain("on GitHub now"); expect(JSON.parse(readFileSync(join(w.dir, "publish.json"), "utf8")).host).toBe("netlify");
    await w.go("github"); expect(w.said()).toContain("On GitHub it gets a new address");
  });
  it("inside another project: says to move it, and changes nothing", async () => {
    const w = world(); on(w.dir, "x"); const inner = join(w.dir, "app"); mkdirSync(inner); writeFileSync(join(inner, "app.glide"), "");
    const words: string[] = []; const same = (s: string) => s;
    expect(await publish(inner, ["github"], async () => 0, { say: (s = "") => { words.push(s); }, teal: same, red: same, amber: same }, { ...{} as Outside })).toBe(1);
    expect(words.join()).toContain("Move your app's folder"); expect(existsSync(join(inner, ".github"))).toBe(false);
  });
});
