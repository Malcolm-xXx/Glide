// What each screen is to someone who hasn't opened it: its address, its title, one line about it, and its words.
// glide build uses this to make a page for search engines and link previews; the runtime uses the titles.
import type * as A from "./ast";

export interface Page {
  name: string; path: string; title: string; about: string;
  /** Screen(App[app]): it needs something to show, so it has no page of its own. */
  given: boolean;
  /** Its titles and lines, in order, as they're written in the code. */
  words: { big: boolean; text: string }[];
}

const textOf = (e: unknown): string => {
  const x = e as A.Expr | undefined;
  return x?.kind === "Text" ? x.value : x?.kind === "Fallback" ? textOf(x.fallback) : ""; // site.title | "Hello": the words it starts with
};

/** /my-apps is MyApps, the same address the app itself shows. */
const slug = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

/** Every screen, the first one at /. The welcome is left out: it only opens once. */
export function pages(program: A.Program): Page[] {
  const setting = (n: string) => { const s = program.body.find((b): b is A.Setting => b.kind === "Setting" && b.name === n); return s?.value.kind === "Text" ? s.value.value : s?.value.kind === "Ref" ? s.value.path.join(".") : ""; };
  const app = setting("name") || "My Glide App", welcome = setting("welcome");
  const all: Page[] = [];
  const read = (n: unknown, into: Page): void => {
    if (Array.isArray(n)) { for (const x of n) read(x, into); return; }
    if (!n || typeof n !== "object") return;
    const c = n as A.Call;
    if (c.kind === "Call" && (c.name === "Title" || c.name === "Text")) {
      const text = c.condition ? "" : textOf(c.args.find((a) => a.kind !== "NamedArg")).trim(); // a line that only shows sometimes isn't what the page says
      if (text && !into.words.some((w) => w.text === text)) into.words.push({ big: c.name === "Title", text });
      return;
    }
    if (c.kind === "Call") read(c.args, into);
  };
  for (const s of program.body) {
    if (s.kind !== "Call" && s.kind !== "Item") continue;
    if (s.kind === "Call" && s.name === "Nav") continue;
    if (s.kind === "Call" && s.name === "Screen") {
      const first = s.args[0], ref = first?.kind === "Ref" ? first : undefined;
      const own = (n: string) => textOf(s.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === n)?.value);
      const name = ref ? ref.path.join(".") : `Screen${all.length + 1}`;
      all.push({ name, path: "/" + slug(name), title: own("title"), about: own("about"), given: !!ref?.with, words: [] });
    }
    if (all.length) read(s, all[all.length - 1]!);
  }
  const home = all.find((p) => p.name.toLowerCase() === "home") ?? all[0];
  for (const p of all) {
    if (p === home) p.path = "/";
    p.title ||= p === home ? app : `${p.name.replace(/([a-z])([A-Z])/g, "$1 $2")} · ${app}`;
    p.about ||= setting("about");
  }
  return all.filter((p) => p.name !== welcome);
}
