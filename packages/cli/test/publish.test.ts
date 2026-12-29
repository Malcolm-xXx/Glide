import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publish, webName, wholeDomain, type Outside, type Ran } from "../src/publish";

const same = (s: string) => s;
/** A pretend Cloudflare, so no test ever goes online. */
function world(o: { signedIn?: boolean; accounts?: string[]; sites?: Record<string, string>; answer?: string | null; node?: string; fail?: Record<string, Partial<Ran>>; leads?: boolean; opens?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "glide-publish-"));
  writeFileSync(join(dir, "app.glide"), 'name: "My Water"\n');
  const sites = { ...o.sites }; const ran: string[] = []; const words: string[] = []; let signedIn = o.signedIn ?? true; let builds = 0; let asked = 0;
  const ok = (out = ""): Ran => ({ code: 0, out, err: "" });
  const out: Outside = {
    node: o.node ?? "24.0.0",
    ask: async () => { asked++; return o.answer === undefined ? "" : o.answer; },
    leads: async () => o.leads ?? false, answers: async () => o.opens ?? false,
    tool: async (args) => {
      const line = args.join(" "); ran.push(line);
      for (const [k, v] of Object.entries(o.fail ?? {})) if (line.startsWith(k)) return { code: 1, out: "", err: "", ...v };
      if (args[0] === "whoami") return signedIn ? ok(JSON.stringify({ loggedIn: true, accounts: (o.accounts ?? ["Me"]).map((name, i) => ({ id: `id${i + 1}`, name })) })) : { code: 1, out: '{"loggedIn":false}', err: "" };
      if (args[0] === "login") { signedIn = true; return ok(); }
      if (args[2] === "list") return ok(JSON.stringify(Object.entries(sites).map(([n, d]) => ({ "Project Name": n, "Project Domains": d }))));
      if (args[2] === "create") { sites[args[3]!] = `${args[3]}-7ab.pages.dev`; return ok(); }
      return ok();
    },
  };
  const go = async (...args: string[]) => { words.length = 0; ran.length = 0;
    return publish(dir, args, async () => { builds++; return 0; }, { say: (s = "") => { words.push(s); }, teal: same, red: same, amber: same }, out); };
  return { dir, sites, ran, go, said: () => words.join("\n"), builds: () => builds, asked: () => asked };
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
    const code = await publish(w.dir, [], async () => 1, { say: () => {}, teal: same, red: same, amber: same }, { node: "24.0.0", ask: async () => "", leads: async () => false, answers: async () => false, tool: async (a) => { ran.push(a[0]!); return { code: 0, out: "", err: "" }; } });
    expect([code, ran]).toEqual([1, []]);
  });
  it("says so when Node is too old, before it does anything", async () => {
    const w = world({ node: "22.18.0" });
    expect(await w.go()).toBe(1);
    expect([w.builds(), w.ran]).toEqual([0, []]);
    expect(w.said()).toContain("nodejs.org");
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
    expect(await world({ accounts: ["Home", "Work"], answer: "9" }).go()).toBe(1);
    const w = world({ accounts: ["Home", "Work"], answer: "2" });
    expect(await w.go()).toBe(0);
    expect(process.env.CLOUDFLARE_ACCOUNT_ID).toBe("id2");
  });
  it("signed in to another account: says so and makes no second copy", async () => {
    const w = world(); await w.go(); delete w.sites["my-water"];
    expect(await w.go()).toBe(1);
    expect(w.said()).toContain("not in the Cloudflare account");
    expect(w.ran.some((r) => r.includes("create") || r.includes("deploy"))).toBe(false);
  });
});

describe("glide publish --domain", () => {
  it("wants the app online first, and a real domain", async () => {
    const w = world();
    expect(await w.go("--domain=mywater.com")).toBe(1); expect(w.said()).toContain("online first");
    for (const bad of ["--domain", "--domain=water", "--domain=a b.com", "--domain=x.com&dir"]) { expect(await w.go(bad)).toBe(1); expect(w.said()).toContain("--domain=mywater.com"); }
  });
  it("a www address: says the exact line to add", async () => {
    const w = world(); await w.go();
    expect(await w.go("--domain=https://www.mywater.com.ng/")).toBe(0);
    expect(w.said()).toContain("Type CNAME   Name www   Value my-water-7ab.pages.dev");
    expect(w.ran.some((r) => r.includes("deploy"))).toBe(false);
  });
  it("a whole domain: nameservers, a word about email, and the easier way", async () => {
    const w = world(); await w.go();
    await w.go("--domain=mywater.com");
    expect(w.said()).toContain("two nameservers"); expect(w.said()).toContain("www.mywater.com"); expect(w.said()).toContain("email");
  });
  it("run again, it checks", async () => {
    const w = world(); await w.go(); w.sites["my-water"] += ", www.mywater.com";
    await w.go("--domain=www.mywater.com"); expect(w.said()).toContain("doesn't open yet"); expect(w.said()).toContain("CNAME");
    const done = world({ opens: true }); await done.go(); done.sites["my-water"] += ", www.mywater.com";
    await done.go("--domain=www.mywater.com"); expect(done.said()).toContain("All done");
  });
  it("names and domains", () => {
    expect([webName("My Water!"), webName("Café 24"), webName("💧"), webName("-a-")]).toEqual(["my-water", "cafe-24", "my-app", "a"]);
    expect(["mywater.com", "mywater.com.ng", "www.mywater.com", "mywater.co.uk"].map(wholeDomain)).toEqual([true, true, false, true]);
  });
});
