// glide publish: puts the finished app online, on the web host the person picks, and gives back its address.
// The first time, the browser opens to make a free account or sign in. After that the same line updates the same address.

import { addPages } from "./pages";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { resolve4 } from "node:dns/promises";
import { github } from "./github";

type HostKey = "cloudflare" | "netlify" | "vercel";
/** Each host's own tool, at the exact version we have read, so a new one can't change what these steps do. node: what that version needs. */
const HOSTS: Record<HostKey, { name: string; tool: string; node: [number, number]; free: string; ends: string }> = {
  cloudflare: { name: "Cloudflare", tool: "wrangler@4.177.0", node: [22, 19], ends: ".pages.dev", free: "Free, for any app. The one we suggest." },
  netlify: { name: "Netlify", tool: "netlify-cli@27.33.0", node: [22, 13], ends: ".netlify.app", free: "Free, for up to 20 updates a month." },
  vercel: { name: "Vercel", tool: "vercel@69.10.0", node: [22, 0], ends: ".vercel.app", free: "Free, for personal apps that don't make money." },
};
const KEYS = Object.keys(HOSTS) as HostKey[];
/** GitHub has no tool to run here, so it goes its own way (github.ts). */
const nameOf = (host: Saved["host"]) => host === "github" ? "GitHub" : HOSTS[host].name;
const DROP = "https://drop.glidelang.dev";

export type Ran = { code: number; out: string; err: string };
/** Everything that reaches outside, so the tests can stand in for it. */
export interface Outside {
  /** Run a host's tool. With show, the person sees what it says; without, we get the words back. */
  tool(tool: string, args: string[], dir: string, show?: boolean): Promise<Ran>;
  /** Ask a question. null means nobody is there to answer. */
  ask(question: string): Promise<string | null>;
  /** Does this domain lead anywhere yet? And does the app answer there? */
  leads(domain: string): Promise<boolean>;
  answers(domain: string): Promise<boolean>;
  wait(ms: number): Promise<void>;
  node: string;
}
export const outside: Outside = {
  tool: (tool, args, dir, show) => new Promise((done) => {
    // Windows starts npx through its shell. Every word we pass is one we made, with no spaces or signs in it.
    const child = spawn("npx", ["--yes", tool, ...args], { cwd: dir, shell: process.platform === "win32",
      stdio: show ? "inherit" : ["ignore", "pipe", "pipe"],
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true",
        NETLIFY_TELEMETRY_DISABLED: "1", VERCEL_TELEMETRY_DISABLED: "1" } });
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
  answers: (domain) => fetch(`https://${domain}/`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok && !SIGN_IN.test(new URL(r.url).hostname), () => false),
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  node: process.versions.node,
};

/** A private app sends visitors to its host's own sign-in page instead. */
const SIGN_IN = /(^|\.)(netlify|vercel)\.com$/;

export interface Look { say(s?: string): void; teal(s: string): string; red(s: string): string; amber(s: string): string }
type Saved = { host: HostKey | "github"; name: string; address: string; id?: string };
type Project = { "Project Name": string; "Project Domains": string };

const savedAt = (dir: string) => join(dir, "publish.json");
function saved(dir: string): Saved | null {
  try {
    const s = JSON.parse(readFileSync(savedAt(dir), "utf8"));
    const host = s.host ?? "cloudflare"; // the first apps were all there
    // Every word goes on a command line, so only plain ones are let in.
    if (host === "github") return /^[A-Za-z0-9._-]+$/.test(s.name) && /^[a-z0-9-]+\.github\.io(\/[A-Za-z0-9._-]+)?$/.test(s.address) ? s : null;
    return KEYS.includes(host) && /^[a-z0-9][a-z0-9-]*$/.test(s.name) && /^[a-z0-9.-]+$/.test(s.address) && (s.id === undefined || /^[a-z0-9-]+$/i.test(s.id)) ? { ...s, host } : null;
  } catch { return null; }
}
/** "My Water!" becomes my-water: only what an address can hold. */
export const webName = (name: unknown) => String(name ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 50).replace(/-+$/, "") || "my-app";
/** Is it a whole domain (mywater.com, mywater.com.ng), not a part of one (www.mywater.com)? */
export function wholeDomain(domain: string): boolean {
  const parts = domain.split(".");
  return parts.length === 2 || (parts.length === 3 && parts[2]!.length === 2 && /^(com|co|org|net|gov|edu|ac|web|name|sch|gen)$/.test(parts[1]!));
}
/** A tool prints a line or two before its answer now and then, so read from the first bracket that works. */
function json<T>(text: string): T | null {
  for (const at of text.matchAll(/^\s*[[{]/gm)) try { return JSON.parse(text.slice(at.index)) as T; } catch { /* the next one */ }
  return null;
}
const domainsOf = (p: Project) => p["Project Domains"].split(",").map((d) => d.trim()).filter(Boolean);

export async function publish(dir: string, args: string[], build: (dir: string) => Promise<number>, look: Look, out: Outside = outside): Promise<number> {
  const { say, teal, red, amber } = look;
  if (!existsSync(join(dir, "app.glide")) && !existsSync(join(dir, "screens"))) { say(red("This folder isn't a Glide app. Go into your app's folder first, then npx glide publish.")); return 1; }

  // One plain word can follow: where it goes (netlify), or your own domain (mywater.com). A dot tells them apart.
  const words = args.filter((a) => a !== "--yes").map((a) => a.toLowerCase());
  if (words.length > 1) { say(red("One word at a time, like this: npx glide publish netlify. Then add your domain: npx glide publish mywater.com")); return 1; }
  const asked = words[0]?.includes(".") ? words[0] : undefined, to = asked ? undefined : words[0];
  const mine = to === "me" || to === "myself";
  if (to !== undefined && !mine && to !== "github" && !KEYS.includes(to as HostKey)) {
    say(red(`I don't know "${to}". Write ${KEYS.join(", ")}, github or me, like this: npx glide publish netlify`));
    say(`  Your own domain? Write all of it: ${teal("npx glide publish mywater.com")}`);
    return 1;
  }
  const domain = asked?.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (asked && !(domain && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(domain))) { say(red("That domain doesn't look right. Write it like this: npx glide publish mywater.com")); return 1; }
  let was = saved(dir);
  if (domain && !was) { say(red("Put your app online first: npx glide publish. Then add your domain.")); return 1; }

  const onGitHub = () => github(dir, look, out, (r) => writeFileSync(savedAt(dir), JSON.stringify({ host: "github", name: r.name, address: r.address }, null, 2) + "\n"));
  if (domain && was!.host === "github") return ownDomain(domain, was!, [], look, out);
  let key: HostKey = was && was.host !== "github" ? was.host : "cloudflare";
  /** Can this computer run the host's tool? */
  const ready = (): boolean => {
    const [big = 0, small = 0] = out.node.split(".").map(Number), need = HOSTS[key].node;
    if (big > need[0] || (big === need[0] && small >= need[1])) return true;
    say(red(`${HOSTS[key].name} needs a newer Node. You have ${out.node}, and it needs ${need.join(".")} or newer.`));
    say(`  Get it free from nodejs.org, then run ${teal("npx glide publish")} again.`);
    return false;
  };
  const stays = was?.host === "github" && !to; // already there, and not asked to move
  if ((was || to) && !mine && to !== "github" && !stays) { if (to) key = to as HostKey; if (!ready()) return 1; }

  // 1. The finished app
  if (!domain && await build(dir)) return 1;
  // Cloudflare opens the app at any address by itself. Other hosts show "not found" unless a 404 page brings the app.
  const anyAddress = () => { if (existsSync(join(dir, "dist", "index.html"))) addPages(join(dir, "dist"), [], {}, ""); };
  if (mine) { anyAddress(); return byHand(look); }
  if (stays) return onGitHub();
  const next = to === "github" ? to : key;
  if (was && next !== was.host) {
    say();
    say(`${teal("◈")} Your app is on ${nameOf(was.host)} now, at https://${was.address}`);
    say(`  On ${nameOf(next)} it gets a new address. The old one stays online, with the app as it is today, until you delete it there.`);
    const yes = args.includes("--yes") ? "yes" : await out.ask("  Type yes to go ahead: ");
    if (!/^\s*y(es)?\s*$/i.test(yes ?? "")) { say("Nothing changed. Your app is still where it was."); return 1; }
    was = null;
    if (to === "github") return onGitHub();
  } else if (to === "github") return onGitHub();
  else if (!was) {
    say();
    say(`${teal("◈")} Now let's put it online, so anyone with its address can open it.`);
    if (!to) {
      say(`  Pick the company that keeps it online. You get a free account there, in your own name.`);
      say();
      KEYS.forEach((k, i) => say(`  ${i + 1}. ${HOSTS[k].name.padEnd(14)}${HOSTS[k].free}`));
      say(`  4. ${"GitHub".padEnd(14)}Free, for personal apps. Everyone can read your code.`);
      say(`  5. ${"Do it myself".padEnd(14)}Glide makes the files. You put them on any web host.`);
      say();
      const answer = args.includes("--yes") ? "1" : await out.ask(`  Type a number and press Enter. Just Enter picks 1. `);
      if (answer === null) { say(red("Nothing went online. Type npx glide publish in your own terminal, so you can answer.")); return 1; }
      const said = answer.trim().toLowerCase() || "1";
      if (said === "4" || said === "github") return onGitHub();
      if (said === "5") { anyAddress(); return byHand(look); }
      const pick = KEYS[Number(said) - 1] ?? KEYS.find((k) => k === said);
      if (!pick) { say(red("Nothing went online. Run it again and type a number from 1 to 5.")); return 1; }
      key = pick;
      if (!ready()) return 1;
    }
    say();
    say(`${teal("◈")} ${HOSTS[key].name} it is. Your browser may open. Make an account or sign in there, then come back here.`);
    if (to && !args.includes("--yes") && await out.ask(`  Press Enter to go ahead, or Ctrl+C to stop. `) === null) {
      say(red("Nothing went online. Type npx glide publish in your own terminal, so you can answer.")); return 1;
    }
  }
  const first = !was;
  const host = HOSTS[key];
  const tool = (args: string[], show?: boolean) => out.tool(host.tool, args, dir, show);
  const keep = (s: Omit<Saved, "host">) => {
    was = { host: key, ...s };
    writeFileSync(savedAt(dir), JSON.stringify({ about: "Where npx glide publish put this app. Keep this file, so the address stays the same.", ...was }, null, 2) + "\n");
  };

  /** Say what went wrong in plain words, and what to do about it. */
  const stuck = (ran: Ran, doing: string): number => {
    const words = `${ran.err}\n${ran.out}`;
    if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|fetch failed/i.test(words)) say(red("I can't reach the internet. Check your connection, then run npx glide publish again."));
    else if (/verif(y|ied|ication)/i.test(words) && /email/i.test(words)) say(red(host.name + " sent you an email. Open it, press the button inside, then run npx glide publish again."));
    else {
      say(red(`${host.name} stopped while ${doing}. Your app is safe on your computer. This is what it said:`));
      const lines = words.replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
      const wrong = lines.filter((l) => /error|✘/i.test(l));
      for (const l of (wrong.length ? wrong : lines).slice(0, 4)) say(`  ${l}`);
      say(`  Run ${teal("npx glide publish")} again. Still stuck? Ask at github.com/Malcolm-xXx/Glide/discussions`);
    }
    return 1;
  };

  // 2. Signed in?
  say(`${teal("◈")} Getting ready.${first ? " The first time can take a few minutes." : ""}`);
  type Account = { id: string; name: string };
  /** Their accounts there, or "out" when nobody is signed in, or null when the tool didn't answer. */
  let ran: Ran = { code: 0, out: "", err: "" };
  const who = async (): Promise<Account[] | "out" | null> => {
    if (key === "netlify") {
      ran = await tool(["api", "listAccountsForUser"]);
      if (ran.code) return /unauthorized|not logged in|authentication required/i.test(ran.err + ran.out) ? "out" : null;
      return json<{ slug: string; name: string }[]>(ran.out)?.map((a) => ({ id: a.slug, name: a.name })) ?? null;
    }
    ran = await tool(["whoami", "--json"]);
    const said = json<{ loggedIn?: boolean; username?: string; accounts?: Account[] }>(ran.out);
    if (!said) return /no existing credentials|not logged in|token is not valid|log in/i.test(ran.err + ran.out) ? "out" : null;
    return key === "vercel" ? (said.username ? [{ id: said.username, name: said.username }] : said.loggedIn === false ? "out" : null) : said.loggedIn ? said.accounts ?? [] : "out";
  };
  let accounts = await who();
  if (accounts === "out") {
    say(`${teal("◈")} ${key === "vercel" ? "Pick how you want to sign in. Then your browser opens." : "Opening your browser. Make a free account or sign in, then press " + (key === "netlify" ? "Authorize." : "Allow.")}`);
    say(`  No page? Copy the long https:// link that shows below, and open it in your browser.`);
    if ((await tool(["login"], true)).code) { say(red("You're not signed in yet, so nothing went online. Run npx glide publish to try again.")); return 1; }
    accounts = await who();
  }
  if (!accounts || accounts === "out") return stuck(ran, "signing you in");
  let account = accounts[0]?.id ?? "";
  // Asked once: after that, the app's own place says which account it is in. Cloudflare's tool wants it every time.
  if (accounts.length > 1 && (key === "cloudflare" ? !process.env.CLOUDFLARE_ACCOUNT_ID : first)) {
    say(`${teal("◈")} You have ${accounts.length} ${host.name} accounts:`);
    accounts.forEach((a, i) => say(`  ${i + 1}. ${a.name}`));
    const pick = accounts[Number(await out.ask("  Which one? Type its number: ")) - 1];
    if (!pick) { say(red(`Nothing went online. Run it again and type a number from 1 to ${accounts.length}.`)); return 1; }
    account = pick.id;
    if (key === "cloudflare") process.env.CLOUDFLARE_ACCOUNT_ID = pick.id;
  }

  // 3. Its place online
  type Place = { name: string; id?: string; domains: string[] };
  const wanted = webName(appName(dir));
  const places = async (): Promise<Place[] | null> => {
    if (key === "netlify") {
      ran = await tool(["sites:list", "--json"]);
      if (ran.code) return null;
      if (!ran.out.trim()) return []; // it says nothing at all when there are none
      return json<{ id: string; name: string; custom_domain?: string | null; domain_aliases?: string[] | null }[]>(ran.out)?.map((s) => ({ id: s.id, name: s.name, domains: [s.custom_domain, ...(s.domain_aliases ?? [])].filter((d): d is string => !!d) })) ?? null;
    }
    if (key === "vercel") {
      ran = await tool(["project", "ls", `--query=${was?.name ?? wanted}`, "--json"]);
      return ran.code ? null : json<{ projects: { name: string }[] }>(ran.out)?.projects.map((p) => ({ name: p.name, domains: [] })) ?? null;
    }
    ran = await tool(["pages", "project", "list", "--json"]);
    return ran.code ? null : json<Project[]>(ran.out)?.map((p) => ({ name: p["Project Name"], domains: domainsOf(p) })) ?? null;
  };
  let all = await places();
  if (!all) return stuck(ran, "looking for your app");
  let place = was && all.find((p) => (was!.id ? p.id === was!.id : p.name === was!.name));
  if (was && !place) {
    say(red(`Your app is at https://${was.address}, but not in the ${host.name} account you're signed in to.`));
    say(`  Sign in to the right one with ${teal(`npx ${host.tool} login`)}, then publish again.`);
    say(`  Want a new address instead? Delete the file publish.json, then publish again.`);
    return 1;
  }
  if (domain) return ownDomain(domain, was!, place!.domains, look, out);
  if (!place) {
    // Never on top of a website they already have: water, then water-2, water-3…
    let name = wanted;
    for (let n = 2; all.some((p) => p.name === name); n++) name = `${wanted}-${n}`;
    const doing = "making a place for your app";
    // Kept now, so if the upload stops halfway the next try goes to the same place.
    if (key === "netlify") {
      ran = await tool(["sites:create", `--name=${name}`, `--account-slug=${account}`, "--disable-linking", "--json"]);
      const made = ran.code ? null : json<{ id: string; name: string }>(ran.out); // the name can be another one, when somebody in the world has it already
      if (!made?.id) return stuck(ran, doing);
      keep({ name: made.name, address: `${made.name}${host.ends}`, id: made.id });
    } else if (key === "vercel") {
      ran = await tool(["project", "create", name]);
      if (ran.code) return stuck(ran, doing);
      keep({ name, address: `${name}${host.ends}` });
    } else {
      ran = await tool(["pages", "project", "create", name, "--production-branch=main", "--force"]);
      if (ran.code) return stuck(ran, doing);
      all = await places();
      place = all?.find((p) => p.name === name);
      if (!place) return stuck(ran, doing);
      keep({ name, address: place.domains.find((d) => d.endsWith(host.ends)) ?? `${name}${host.ends}` });
    }
  }

  // 4. Up it goes
  say(`${teal("◈")} Sending your app…`);
  if (key !== "cloudflare") anyAddress();
  if (key === "netlify") ran = await tool(["deploy", "--dir=dist", "--no-build", "--prod", `--site=${was!.id}`, "--message=glide-publish", "--json"]);
  else if (key === "vercel") {
    // Vercel only finds about.html at /about when it's told to. The other two do it by themselves.
    const rules = join(dir, "dist", "vercel.json");
    if (!existsSync(rules) && existsSync(join(dir, "dist")) && readdirSync(join(dir, "dist")).some((f) => f.endsWith(".html") && f !== "index.html")) writeFileSync(rules, '{ "cleanUrls": true }\n');
    ran = await tool(["deploy", "dist", `--project=${was!.name}`, "--prod", "--yes", "--json"]);
  } else ran = await tool(["pages", "deploy", "dist", `--project-name=${was!.name}`, "--branch=main", "--commit-dirty=true", "--commit-message=glide-publish", "--force"]);
  if (ran.code) return stuck(ran, "sending your app");
  const own = place?.domains.filter((d) => !d.endsWith(host.ends)) ?? [];
  if (key === "vercel") {
    // The address is only sure now: another one is given when somebody in the world has this name already.
    const said = json<{ productionUrl?: string; deployment?: { productionUrl?: string } }>(ran.out);
    const at = (said?.productionUrl ?? said?.deployment?.productionUrl ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (/^[a-z0-9.-]+$/.test(at)) { if (at.endsWith(host.ends)) { if (at !== was!.address) keep({ name: was!.name, address: at }); } else own.push(at); }
  }
  say();
  say(`${teal("◈")} Your app is online: ${teal(`https://${was!.address}`)}`);
  for (const d of own) say(`  and at ${teal(`https://${d}`)}`);
  if (key !== "cloudflare" && !await out.answers(was!.address)) {
    say();
    say(amber(`  One more thing: it doesn't open for other people yet.`));
    if (key === "netlify") say(`  New apps on Netlify can start private. Open https://app.netlify.com/projects/${was!.name}, press the share button at the top, then Public. Then scroll down in that box and press Make public.`);
    else say(`  Open https://vercel.com/dashboard, press ${was!.name}, then Settings, then Deployment Protection, and turn off Vercel Authentication.`);
  } else if (first) say(`  It's brand new, so give it a minute to wake up.`);
  say();
  say(`  On your phone: open that address, then install it.`);
  say(`    Android: tap Install.  iPhone: tap Share, then Add to Home Screen.`);
  say(`  Changed something? Run ${teal("npx glide publish")} again. The address stays the same.`);
  if (!own.length) say(`  Have your own domain? ${teal("npx glide publish mywater.com")}`);
  say(`  Want people to find it? Open ${DROP}, tap Put your app in Drop, and paste the address.`);
  return 0;
}

/** Any other web host: the files are ready, and this is what to do with them. */
function byHand({ say, teal }: Look): number {
  say();
  say(`${teal("◈")} Your finished app is in the folder ${teal("dist")}, inside your app's folder. It works on any web host.`);
  say(`  1. Sign in to your web host, and find where it keeps your website's files.`);
  say(`     It may be called File Manager, public_html, Upload or Deploy.`);
  say(`  2. Put everything that is inside ${teal("dist")} there. Not the folder itself: index.html goes at the top.`);
  say(`  3. Open your address. It must start with https://, or phones can't install the app.`);
  say();
  say(`  Changed something? Run ${teal("npm run build")}, then put the new files there in place of the old ones.`);
  return 0;
}

/** The app's name, or its folder's while it still has the name every new app starts with. */
function appName(dir: string): string {
  const app = join(dir, "app.glide");
  const named = existsSync(app) ? /^name:\s*"([^"]+)"/m.exec(readFileSync(app, "utf8"))?.[1]?.trim() : "";
  return named && named !== "My App" ? named : basename(dir);
}

/** Their own domain: only they can change it, so say exactly what to press and what to type, and check it. */
async function ownDomain(domain: string, was: Saved, has: string[], { say, teal, amber }: Look, out: Outside): Promise<number> {
  const again = `npx glide publish ${domain}`;
  const name = nameOf(was.host);
  // Vercel's tool doesn't list an app's domains, so there the address itself is the check.
  if (has.includes(domain) || was.host === "vercel" || was.host === "github") {
    if (await out.answers(domain)) { say(`${teal("◈")} ${was.host === "vercel" || was.host === "github" ? `https://${domain} opens. Is it your app? Then you're` : `Your app is at ${teal(`https://${domain}`)}. All`} done.`); return 0; }
  }
  if (has.includes(domain)) {
    say(amber(`${domain} is on your app, but it doesn't open yet.`));
    if (await out.leads(domain)) say(`  It's nearly there. This can take a few minutes, and sometimes a day.`);
    else if (wholeDomain(domain) && was.host === "cloudflare") say(`  Go to the site where you bought it, and check that its nameservers are the two Cloudflare gave you.`);
    else line();
    say(`  To check again: ${teal(again)}`);
    return 0;
  }
  say();
  say(`${teal("◈")} Three steps put your app at ${teal(domain)}. You need to own it already.`);
  if (was.host === "vercel") {
    say(`  1. Open https://vercel.com/dashboard, press ${was.name}, then Settings, then Domains.`);
    say(`  2. Press Add Domain, type ${teal(domain)}, and add it.`);
    say(`  3. ${name} shows a line with a Type, a Name and a Value. Go to the site where you bought it, find DNS, and add that line.`);
    say();
    say(`  Then check it with ${teal(again)}`);
    return 0;
  }
  if (was.host === "github") {
    const owner = was.address.split(".")[0]!;
    say(`  1. Open https://github.com/${owner}/${was.name}/settings/pages`);
    say(`  2. Under Custom domain, type ${teal(domain)}, and press Save.`);
    line("  3. ");
    say();
    say(`  Then open https://github.com/${owner}/${was.name}/actions/workflows/glide.yml and press Run workflow, so your app learns its new address.`);
    say(`  Then check it with ${teal(again)}`);
    return 0;
  }
  if (was.host === "netlify") {
    say(`  1. Open https://app.netlify.com/projects/${was.name}/domain-management`);
    say(`  2. Press Add a domain, type ${teal(domain)}, and follow its steps.`);
    line("  3. ");
    say();
    say(`  Then check it with ${teal(again)}`);
    return 0;
  }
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
    const whole = wholeDomain(domain); // only Netlify and GitHub get here with one: these are the numbers their guides give
    const name = host.slice(0, wholeDomain(host.slice(-3).join(".")) && host.length > 3 ? -3 : -2).join(".");
    const numbers = was.host === "github" ? ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"] : ["75.2.60.5"];
    say(`${step}Go to the site where you bought it, find DNS, and add ${whole && numbers.length > 1 ? "these lines" : "this line"}:`);
    if (whole) for (const n of numbers) say(`${pad}Type ${teal("A")}   Name ${teal("@")}   Value ${teal(n)}`);
    else say(`${pad}Type ${teal("CNAME")}   Name ${teal(name)}   Value ${teal(was.address.split("/")[0]!)}`);
  }
}
