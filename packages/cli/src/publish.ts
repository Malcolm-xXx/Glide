// glide publish: puts the finished app online, on Cloudflare's free plan, and gives back its address.
// The first time, the browser opens to make a free account or sign in. After that the same line updates the same address.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { resolve4 } from "node:dns/promises";

/** The exact version we have read and tried, so a new one can't change what these steps do. */
const TOOL = "wrangler@4.177.0";
const NODE = [22, 19]; // what that version needs
const DROP = "https://drop.glidelang.dev";

export type Ran = { code: number; out: string; err: string };
/** Everything that reaches outside, so the tests can stand in for it. */
export interface Outside {
  /** Run Cloudflare's tool. With show, the person sees what it says; without, we get the words back. */
  tool(args: string[], dir: string, show?: boolean): Promise<Ran>;
  /** Ask a question. null means nobody is there to answer. */
  ask(question: string): Promise<string | null>;
  /** Does this domain lead anywhere yet? And does the app answer there? */
  leads(domain: string): Promise<boolean>;
  answers(domain: string): Promise<boolean>;
  node: string;
}
export const outside: Outside = {
  tool: (args, dir, show) => new Promise((done) => {
    // Windows starts npx through its shell. Every word we pass is one we made, with no spaces or signs in it.
    const child = spawn("npx", ["--yes", TOOL, ...args], { cwd: dir, shell: process.platform === "win32",
      stdio: show ? "inherit" : ["ignore", "pipe", "pipe"],
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" } });
    let out = "", err = "";
    child.stdout?.on("data", (d) => { out += d; });
    child.stderr?.on("data", (d) => { err += d; });
    child.on("error", (e) => done({ code: 1, out, err: `${err}${e.message}` }));
    child.on("close", (code) => done({ code: code ?? 1, out, err }));
  }),
  ask: async (question) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY) return null;
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.on("SIGINT", () => { console.log("\nStopped. Nothing went online."); process.exit(130); });
    try { return await lines.question(question); } finally { lines.close(); }
  },
  leads: (domain) => resolve4(domain).then((a) => a.length > 0, () => false),
  answers: (domain) => fetch(`https://${domain}/`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false),
  node: process.versions.node,
};

export interface Look { say(s?: string): void; teal(s: string): string; red(s: string): string; amber(s: string): string }
type Saved = { name: string; address: string };
type Project = { "Project Name": string; "Project Domains": string };

const savedAt = (dir: string) => join(dir, "publish.json");
function saved(dir: string): Saved | null {
  try { const s = JSON.parse(readFileSync(savedAt(dir), "utf8")); return webName(s.name) === s.name && /^[a-z0-9.-]+$/.test(s.address) ? s : null; } catch { return null; }
}
/** "My Water!" becomes my-water: only what an address can hold. */
export const webName = (name: unknown) => String(name ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 50).replace(/-+$/, "") || "my-app";
/** Is it a whole domain (mywater.com, mywater.com.ng), not a part of one (www.mywater.com)? */
export function wholeDomain(domain: string): boolean {
  const parts = domain.split(".");
  return parts.length === 2 || (parts.length === 3 && parts[2]!.length === 2 && /^(com|co|org|net|gov|edu|ac|web|name|sch|gen)$/.test(parts[1]!));
}
/** The tool prints a line or two before its list now and then, so read from the first bracket. */
function json<T>(text: string): T | null {
  const at = text.search(/[[{]/);
  try { return at < 0 ? null : JSON.parse(text.slice(at)) as T; } catch { return null; }
}
const domainsOf = (p: Project) => p["Project Domains"].split(",").map((d) => d.trim()).filter(Boolean);

export async function publish(dir: string, args: string[], build: (dir: string) => Promise<number>, look: Look, out: Outside = outside): Promise<number> {
  const { say, teal, red, amber } = look;
  if (!existsSync(join(dir, "app.glide")) && !existsSync(join(dir, "screens"))) { say(red("This folder isn't a Glide app. Go into your app's folder first, then npx glide publish.")); return 1; }

  const asked = args.find((a) => a.startsWith("--domain"));
  const domain = asked?.replace(/^--domain=?/, "").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (asked && !(domain && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(domain))) { say(red("Write your domain after the equals sign, like this: npx glide publish --domain=mywater.com")); return 1; }
  let was = saved(dir);
  const first = !was;
  if (domain && !was) { say(red("Put your app online first: npx glide publish. Then add your domain.")); return 1; }

  const [big = 0, small = 0] = out.node.split(".").map(Number);
  if (big < NODE[0]! || (big === NODE[0] && small < NODE[1]!)) {
    say(red(`Publishing needs a newer Node. You have ${out.node}, and it needs ${NODE.join(".")} or newer.`));
    say(`  Get it free from nodejs.org, then run ${teal("npx glide publish")} again.`);
    return 1;
  }

  /** Say what went wrong in plain words, and what to do about it. */
  const stuck = (ran: Ran, doing: string): number => {
    const words = `${ran.err}\n${ran.out}`;
    if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|fetch failed/i.test(words)) say(red("I can't reach the internet. Check your connection, then run npx glide publish again."));
    else if (/verif(y|ied|ication)/i.test(words) && /email/i.test(words)) say(red("Cloudflare sent you an email. Open it, press the button inside, then run npx glide publish again."));
    else {
      say(red(`Cloudflare stopped while ${doing}. Your app is safe on your computer. This is what it said:`));
      const lines = words.replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
      const wrong = lines.filter((l) => /error|✘/i.test(l));
      for (const l of (wrong.length ? wrong : lines).slice(0, 4)) say(`  ${l}`);
      say(`  Run ${teal("npx glide publish")} again. Still stuck? Ask at github.com/Malcolm-xXx/Glide/discussions`);
    }
    return 1;
  };

  // 1. The finished app
  if (!domain) {
    if (await build(dir)) return 1;
    if (!was) {
      say();
      say(`${teal("◈")} Now let's put it online, so anyone with its address can open it.`);
      say(`  It goes on Cloudflare, which is free and doesn't ask for a card.`);
      say(`  Your browser may open. Make an account or sign in there, press Allow, then come back here.`);
      if (!args.includes("--yes") && await out.ask(`  Press Enter to go ahead, or Ctrl+C to stop. `) === null) {
        say(red("Nothing went online. Type npx glide publish in your own terminal, so you can answer.")); return 1;
      }
    }
  }

  // 2. Signed in?
  say(`${teal("◈")} Getting ready.${first ? " The first time can take a minute." : ""}`);
  type Who = { loggedIn: boolean; accounts?: { id: string; name: string }[] };
  let ran = await out.tool(["whoami", "--json"], dir);
  let who = json<Who>(ran.out);
  if (!who) return stuck(ran, "getting ready");
  if (!who.loggedIn) {
    say(`${teal("◈")} Opening your browser. Make a free account or sign in, then press Allow.`);
    if ((await out.tool(["login"], dir, true)).code) { say(red("You're not signed in yet, so nothing went online. Run npx glide publish to try again.")); return 1; }
    ran = await out.tool(["whoami", "--json"], dir);
    who = json<Who>(ran.out);
    if (!who?.loggedIn) return stuck(ran, "signing you in");
  }
  if ((who.accounts?.length ?? 0) > 1 && !process.env.CLOUDFLARE_ACCOUNT_ID) {
    const all = who.accounts!;
    say(`${teal("◈")} You have ${all.length} Cloudflare accounts:`);
    all.forEach((a, i) => say(`  ${i + 1}. ${a.name}`));
    const pick = all[Number(await out.ask("  Which one? Type its number: ")) - 1];
    if (!pick) { say(red(`Nothing went online. Run it again and type a number from 1 to ${all.length}.`)); return 1; }
    process.env.CLOUDFLARE_ACCOUNT_ID = pick.id;
  }

  // 3. Its place online
  const list = async () => { ran = await out.tool(["pages", "project", "list", "--json"], dir); return ran.code ? null : json<Project[]>(ran.out); };
  let all = await list();
  if (!all) return stuck(ran, "looking for your app");
  let mine = was && all.find((p) => p["Project Name"] === was!.name);
  if (was && !mine) {
    say(red(`Your app is at https://${was.address}, but not in the Cloudflare account you're signed in to.`));
    say(`  Sign in to the right one with ${teal(`npx ${TOOL} login`)}, then publish again.`);
    say(`  Want a new address instead? Delete the file publish.json, then publish again.`);
    return 1;
  }
  if (domain) return ownDomain(domain, was!, mine!, look, out);
  if (!mine) {
    // Never on top of a website they already have: water, then water-2, water-3…
    const wanted = webName(appName(dir));
    let name = wanted;
    for (let n = 2; all.some((p) => p["Project Name"] === name); n++) name = `${wanted}-${n}`;
    ran = await out.tool(["pages", "project", "create", name, "--production-branch=main", "--force"], dir);
    if (ran.code) return stuck(ran, "making a place for your app");
    all = await list();
    mine = all?.find((p) => p["Project Name"] === name);
    if (!mine) return stuck(ran, "making a place for your app");
    // Kept now, so if the upload stops halfway the next try goes to the same place.
    was = { name, address: domainsOf(mine).find((d) => d.endsWith(".pages.dev")) ?? `${name}.pages.dev` };
    writeFileSync(savedAt(dir), JSON.stringify({ about: "Where npx glide publish put this app. Keep this file, so the address stays the same.", ...was }, null, 2) + "\n");
  }

  // 4. Up it goes
  say(`${teal("◈")} Sending your app…`);
  ran = await out.tool(["pages", "deploy", "dist", `--project-name=${was!.name}`, "--branch=main", "--commit-dirty=true", "--commit-message=glide-publish", "--force"], dir);
  if (ran.code) return stuck(ran, "sending your app");
  const own = domainsOf(mine!).filter((d) => !d.endsWith(".pages.dev"));
  say();
  say(`${teal("◈")} Your app is online: ${teal(`https://${was!.address}`)}`);
  for (const d of own) say(`  and at ${teal(`https://${d}`)}`);
  if (first) say(`  It's brand new, so give it a minute to wake up.`);
  say();
  say(`  On your phone: open that address, then install it.`);
  say(`    Android: tap Install.  iPhone: tap Share, then Add to Home Screen.`);
  say(`  Changed something? Run ${teal("npx glide publish")} again. The address stays the same.`);
  if (!own.length) say(`  Have your own domain? ${teal("npx glide publish --domain=mywater.com")}`);
  say(`  Want people to find it? Open ${DROP}, tap Put your app in Drop, and paste the address.`);
  return 0;
}

/** The app's name, or its folder's while it still has the name every new app starts with. */
function appName(dir: string): string {
  const app = join(dir, "app.glide");
  const named = existsSync(app) ? /^name:\s*"([^"]+)"/m.exec(readFileSync(app, "utf8"))?.[1]?.trim() : "";
  return named && named !== "My App" ? named : basename(dir);
}

/** Their own domain: only they can change it, so say exactly what to press and what to type, and check it. */
async function ownDomain(domain: string, was: Saved, mine: Project, { say, teal, amber }: Look, out: Outside): Promise<number> {
  const again = `npx glide publish --domain=${domain}`;
  if (domainsOf(mine).includes(domain)) {
    if (await out.answers(domain)) { say(`${teal("◈")} Your app is at ${teal(`https://${domain}`)}. All done.`); return 0; }
    say(amber(`${domain} is on your app, but it doesn't open yet.`));
    if (await out.leads(domain)) say(`  It's nearly there. This can take a few minutes, and sometimes a day.`);
    else if (wholeDomain(domain)) say(`  Go to the site where you bought it, and check that its nameservers are the two Cloudflare gave you.`);
    else line();
    say(`  To check again: ${teal(again)}`);
    return 0;
  }
  say();
  say(`${teal("◈")} Three steps put your app at ${teal(domain)}. You need to own it already.`);
  say(`  1. Open https://dash.cloudflare.com/?to=/:account/pages/view/${was.name}/domains`);
  say(`  2. Press Set up a custom domain, type ${teal(domain)}, and press Continue.`);
  if (wholeDomain(domain)) {
    say(`  3. Cloudflare gives you two nameservers. Go to the site where you bought ${domain},`);
    say(`     find Nameservers, and put those two in place of the ones there.`);
    say(amber(`     Do you get email at ${domain}? Check that Cloudflare copied its records first, or email can stop.`));
    say(`     Easier: use ${teal(`www.${domain}`)}. That only needs one line added.`);
  } else line("  3. ");
  say();
  say(`  Then check it with ${teal(again)}`);
  return 0;

  function line(step = "  ") {
    const pad = " ".repeat(step.length);
    const host = domain.split(".");
    const name = host.slice(0, wholeDomain(host.slice(-3).join(".")) && host.length > 3 ? -3 : -2).join(".");
    say(`${step}Go to the site where you bought it, find DNS, and add this line:`);
    say(`${pad}Type ${teal("CNAME")}   Name ${teal(name)}   Value ${teal(was.address)}`);
  }
}
