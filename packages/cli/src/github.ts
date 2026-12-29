// npx glide publish github: GitHub keeps the app's code and puts it online again after every change.
// There is no tool to sign in with. Glide writes one small file that tells GitHub what to do, and says which buttons to press.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Look, Outside } from "./publish";

const WORKFLOW = `# Made by npx glide publish. Each time you send a change to GitHub, this puts your app online again.
name: Put the app online
on:
  push:
    branches: [main, master]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
jobs:
  online:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.online.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - id: pages
        uses: actions/configure-pages@v6
      - run: npm install
      - run: npx glide build
        env:
          GLIDE_FOLDER: \${{ steps.pages.outputs.base_path }}
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist
      - id: online
        uses: actions/deploy-pages@v5
`;
/** What stays on the computer: big folders GitHub makes again by itself, and files that can hold secrets. */
const STAYS = ["node_modules", "dist", ".glide", ".env"];

export type Repo = { owner: string; name: string; address: string };
/** Where this folder lives on GitHub, read from git's own notes. null: not there yet. */
export function repoOf(dir: string): Repo | null {
  let notes: string;
  try { notes = readFileSync(join(dir, ".git", "config"), "utf8"); } catch { return null; }
  const origin = /\[remote "origin"\]([^[]*)/.exec(notes)?.[1] ?? "";
  const at = /^\s*url\s*=\s*\S*github\.com[:/]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?\s*$/m.exec(origin);
  if (!at) return null;
  const owner = at[1]!, name = at[2]!, site = `${owner.toLowerCase()}.github.io`;
  return { owner, name, address: name.toLowerCase() === site ? site : `${site}/${name}` };
}
/** A folder further up that is already a project of its own: GitHub would only read the file from there. */
function insideAnother(dir: string): boolean {
  if (existsSync(join(dir, ".git"))) return false;
  for (let up = dirname(dir), was = dir; up !== was; was = up, up = dirname(up)) if (existsSync(join(up, ".git"))) return true;
  return false;
}

export async function github(dir: string, { say, teal, red, amber }: Look, out: Outside, keep: (r: Repo) => void): Promise<number> {
  if (insideAnother(dir)) {
    say(red("Your app is inside a folder that is already a project of its own on this computer, so GitHub can't put just the app online."));
    say(`  Move your app's folder somewhere else, like your Desktop, then run ${teal("npx glide publish github")} again.`);
    return 1;
  }
  const flow = join(dir, ".github", "workflows", "glide.yml"), fresh = !existsSync(flow);
  if (fresh) { mkdirSync(dirname(flow), { recursive: true }); writeFileSync(flow, WORKFLOW); }
  const ignore = join(dir, ".gitignore"), had = existsSync(ignore) ? readFileSync(ignore, "utf8") : "";
  const missing = STAYS.filter((f) => !had.split(/\r?\n/).some((l) => l.trim().replace(/^\/|\/$/g, "") === f));
  if (missing.length) writeFileSync(ignore, `${had}${had && !had.endsWith("\n") ? "\n" : ""}${missing.join("\n")}\n`);

  let repo = repoOf(dir);
  const send = () => {
    say(`     In GitHub Desktop, type a few words about your change in the box that says Summary.`);
    say(`     Press Commit, then Push origin at the top.`);
  };
  say();
  if (repo && await out.answers(repo.address)) {
    keep(repo);
    say(`${teal("◈")} Your app is on GitHub, at ${teal(`https://${repo.address}`)}`);
    say(`  Changed something? Send it, and GitHub updates your app in a minute or two:`);
    send();
    return 0;
  }
  say(`${teal("◈")} GitHub it is. It keeps your app's code, and puts the app online each time you send a change.`);
  say(amber(`  Everyone can read your app's code there: on the free plan, GitHub only puts public projects online.`));
  say();
  if (!repo) {
    say(`  1. Get GitHub Desktop, free, from ${teal("https://desktop.github.com")}. Open it and sign in, or make an account.`);
    say(`  2. Press File, then Add Local Repository, and choose this folder:`);
    say(`     ${dir}`);
    say(`     It says this isn't a repository yet. Press create a repository, then Create Repository.`);
    say(`  3. Press Publish repository, take the tick off Keep this code private, and press Publish Repository.`);
  } else if (fresh) {
    say(`  First, send GitHub the small file Glide just made:`);
    send();
  }
  if (!repo || fresh) {
    say();
    const done = await out.ask("  Press Enter when that's done. ");
    repo = repoOf(dir);
    if (done === null || !repo) {
      if (done !== null) say(red("I can't see it on GitHub yet, so your app isn't online."));
      say(`  When it's on GitHub, run ${teal("npx glide publish github")} again for the last two steps.`);
      return done === null ? 0 : 1;
    }
    say();
  }
  keep(repo);
  const page = `https://github.com/${repo.owner}/${repo.name}`;
  say(`  Two last steps, only this once:`);
  say(`  1. Open ${teal(`${page}/settings/pages`)}`);
  say(`     Under Source, pick GitHub Actions.`);
  say(`  2. Open ${teal(`${page}/actions/workflows/glide.yml`)}`);
  say(`     Press Run workflow, then the green Run workflow. A red ✗ from before is fine: GitHub tried too early.`);
  say();
  if (await out.ask("  Press Enter when that's done. ") === null) { say(`  Your app will be at ${teal(`https://${repo.address}`)}`); return 0; }
  say(`${teal("◈")} Waiting for GitHub. This takes a minute or two…`);
  for (let n = 0; n < 24; n++) {
    if (await out.answers(repo.address)) {
      say();
      say(`${teal("◈")} Your app is online: ${teal(`https://${repo.address}`)}`);
      say(`  On your phone: open that address, then install it.`);
      say(`  Changed something? Send it, and GitHub updates your app by itself:`);
      send();
      return 0;
    }
    await out.wait(10_000);
  }
  say(amber(`It isn't online yet. Open ${page}/actions and look at the newest line.`));
  say(`  A yellow dot: it's still working. A red ✗: press it to see what went wrong.`);
  say(`  Then run ${teal("npx glide publish github")} again.`);
  return 1;
}
