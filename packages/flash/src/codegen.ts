// The code generator: turns a checked Glide tree into plain JavaScript that calls
// the runtime (@glide-dev/runtime). One signal per value that changes, direct DOM,
// no Virtual DOM. In dev mode every element remembers its line, for code ↔ screen links.

import { pages } from "./pages";
import type * as A from "./ast";
import { COMPONENTS } from "./parser";
import { SIZES, SIDES, CORNERS, MOTION_WORDS, LAYOUT_WORDS, BUILT_IN, DOINGS, ACCOUNT, isTable } from "./validator";

export interface CodegenOptions {
  /** "function": a function body taking the runtime as `$` (Sandbox runs this). "module": an ES module (the CLI writes this). */
  format?: "function" | "module";
  /** Tag elements with their source line (Sandbox). Left out of production builds. */
  dev?: boolean;
}

const FILE = /\.(png|jpe?g|gif|svg|webp|avif|ico)$/i;
const RESERVED = new Set("break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static await enum implements interface package private protected public arguments eval undefined".split(" "));
const CONTAINERS = new Set(["Screen", "Card", "List", "Sheet", "Nav"]);
const isName = (s: string) => /^\p{Lu}/u.test(s);
const q = (s: string) => JSON.stringify(s);

/** A Glide value name as a safe JavaScript name: `count` stays `count`, `new` becomes `new_`. */
export function ident(name: string) {
  const s = name.replace(/[^\p{L}\p{N}_$]/gu, "_");
  return RESERVED.has(s) || /^\p{N}/u.test(s) ? `${s}_` : s;
}

export function generate(program: A.Program, options: CodegenOptions = {}): string {
  const dev = options.dev ?? false;
  const out: string[] = [];
  const signals = new Map<string, string>(); // name → initial code
  // supabase: and supabaseKey: — where Data("table") reads from. Supabase's own Copy button adds /rest/v1/ to the address, so that comes off.
  const conf: Record<string, string> = {};
  for (const s of program.body) if (s.kind === "Setting" && s.value.kind === "Text") conf[s.name] = s.value.value;
  if (conf.supabase) conf.supabase = conf.supabase.replace(/(\/rest\/v1)?\/*$/, "");
  // server: "https://…" is the other place data can live. It has no key, and that's how the runtime tells them apart.
  const home = conf.server ? `${q(conf.server)}, ""` : `${q(conf.supabase ?? "")}, ${q(conf.supabaseKey ?? "")}`;

  // Names a List or a Screen gives (each today in …), which win over Glide's own words.
  const given = new Set<string>();
  const findGiven = (n: unknown): void => {
    if (!n || typeof n !== "object") return;
    if ((n as A.Each).kind === "Each" || (n as A.Any).kind === "Any") given.add((n as A.Each).item);
    const c = n as A.Call, w = c.kind === "Call" && c.name === "Screen" && c.args[0]?.kind === "Ref" ? c.args[0].with : undefined;
    if (w?.kind === "Ref") given.add(w.path[0]!);
    Object.values(n).forEach(findGiven);
  };
  findGiven(program.body);
  /** {money} and {clock}: how the numbers in a line are written. */
  let shown: "" | "money" | "clock" = "";
  // ── Values ────────────────────────────────────────────────
  const value = (e: A.Expr | A.Item | A.NamedArg): string => {
    switch (e.kind) {
      case "Text": return q(e.value);
      case "Number": return String(e.value);
      case "Color": return q(e.value);
      case "Ref": {
        const whole = e.path.join(".");
        const head = e.path[0]!;
        if (isName(head) || FILE.test(whole)) return q(whole);
        if (whole === "true" || whole === "false") return whole;
        if (whole === "empty" && !signals.has(head) && !given.has(head)) return "[]"; // notes is empty
        const base = BUILT_IN.has(head) && !signals.has(head) && !given.has(head) ? `$.${head}()` : `${ident(head)}()`;
        return e.path.length > 1 ? `$.at(${base}, ${JSON.stringify(e.path.slice(1))})` : base;
      }
      case "Join": return e.parts.map((p) => `$.str(${shown && p.kind !== "Text" ? `$.${shown}(${value(p)})` : value(p)})`).join(" + ");
      case "Fallback": return `$.or(${value(e.value)}, () => ${value(e.fallback)})`;
      case "Math": return `$.math(${q(e.op)}, ${value(e.left)}, ${value(e.right)})`;
      case "Negate": return `-(${value(e.value)})`;
      case "Call": {
        if (e.name === "Random" && e.each) return `$.random($.only(${value(e.each.source)}, (${ident(e.each.item)}) => ${e.each.filter ? condition(e.each.filter) : "true"}))`;
        if (e.name === "Find" && e.each) return `$.find($.only(${value(e.each.source)}, (${ident(e.each.item)}) => ${e.each.filter ? condition(e.each.filter) : "true"}))`;
        if (e.name === "Random") return `$.random(${e.args.filter((a) => a.kind !== "NamedArg").map((a) => value(a)).join(", ")})`;
        if (e.name !== "Data" || !e.args[0]) return "undefined";
        const src = e.args[0];
        // Data("apps"): a plain name is a Supabase table; anything with / . or : is a file or web address.
        if (src.kind === "Text" && isTable(src.value)) {
          const ask: Record<string, string | boolean> = {};
          for (const a of e.args.slice(1)) {
            if (a.kind === "NamedArg" && (a.name === "where" || a.name === "sort" || a.name === "by") && a.value.kind === "Ref") ask[a.name] = a.value.path.join(".");
            else if (a.kind === "Ref" && a.path.length === 1 && ["newest", "highest"].includes(a.path[0]!)) ask.desc = true;
            else if (a.kind === "Ref" && a.path.length === 1 && a.path[0] === "one") ask.one = true;
            else if (a.kind === "NamedArg" && a.name === "first" && a.value.kind === "Number") ask.first = String(a.value.value);
          }
          return `$.table(${home}, ${q(src.value)}, ${JSON.stringify(ask)})`;
        }
        return `$.data(${value(src)})`;
      }
      case "Item": return value(e.value);
      case "NamedArg": return value(e.value);
    }
  };
  const getter = (e: A.Expr | undefined) => (e ? `() => ${value(e)}` : "undefined");

  const condition = (c: A.Condition): string => {
    switch (c.kind) {
      case "Is": if (c.than) return `${c.negated ? "!" : ""}$.${c.than}(${value(c.left)}, ${value(c.right)})`;
        return `${c.negated ? "!" : ""}$.eq(${value(c.left)}, ${value(c.right)})`;
      case "Has": return `$.has(${value(c.left)}, ${value(c.right)})`;
      case "Not": return `!(${condition(c.value)})`;
      case "And": return `(${condition(c.left)} && ${condition(c.right)})`;
      case "Or": return `(${condition(c.left)} || ${condition(c.right)})`;
      case "Any": return `$.any(${value(c.source)}, (${ident(c.item)}) => ${condition(c.where)})`;
      case "Truthy": return `$.truthy(${value(c.value)})`;
    }
  };

  // ── Actions (after →) ─────────────────────────────────────
  // Sending a code, signing in and Add(…) wait for the internet, so their whole chain waits too.
  const where = () => `${home}`;
  const asks = (a: A.SingleAction): a is A.SetValue & { value: A.Call } => a.kind === "Set" && a.value.kind === "Call" && a.value.name === "Ask";
  const plugged = new Set((program.actions ?? []).map((a) => a.name));
  /** → code is ScanQR, → place is Location("Lagos"): a plugin's answer, kept in a value. */
  const answers = (a: A.SingleAction): A.Call | undefined => {
    if (a.kind !== "Set") return undefined;
    const v = a.value;
    if (v.kind === "Call" && plugged.has(v.name)) return v;
    return v.kind === "Ref" && v.path.length === 1 && !v.with && plugged.has(v.path[0]!) ? { ...v, kind: "Call", name: v.path[0]!, args: [] } as A.Call : undefined;
  };
  /** What a plugin is given: the plain values, then { name: value } for the named ones. */
  const givenTo = (c: A.Call) => {
    const plain = c.args.filter((x) => x.kind !== "NamedArg").map((x) => value(x as A.Expr));
    const named = c.args.filter((x): x is A.NamedArg => x.kind === "NamedArg").map((x) => `${q(x.name)}: ${value(x.value)}`);
    const needs = program.actions?.find((x) => x.name === c.name)?.needs ?? [];
    named.unshift(...needs.map((n) => `${q(n)}: ${q(conf[n] ?? "")}`)); // its settings from app.glide, unless the line gives its own
    if (named.length) plain.push(`{ ${named.join(", ")} }`);
    return plain.join(", ");
  };
  /** Add(notes, …) with no quotes: a list in a value, not a table. */
  const onPhone = (a: A.SingleAction): boolean => a.kind === "Call" && (["Change", "Delete"].includes(a.name) && !!a.each || ["Add", "Change", "Delete"].includes(a.name) && a.args[0]?.kind === "Ref");
  const waits = (a: A.SingleAction) => !onPhone(a) && ((a.kind === "Call" && plugged.has(a.name)) || (a.kind === "Call" && a.name === "Notify" && a.args.some((x) => x.kind === "NamedArg")) || (a.kind === "Do" && ACCOUNT.includes(a.name)) || (a.kind === "Call" && ["Add", "Save", "Change", "Delete"].includes(a.name)) || asks(a) || !!answers(a));
  const step = (a: A.SingleAction): string => {
    switch (a.kind) {
      case "Route": return `$.go(${q(a.path)}${a.with ? `, ${value(a.with)}` : ""})`;
      case "Back": return "$.back()";
      case "Set": {
        if (asks(a)) { // → site is Ask("read-manifest", link: link): wait for the function's answer
          const fn = a.value.args[0]?.kind === "Text" ? a.value.args[0].value : "";
          const body = a.value.args.filter((x): x is A.NamedArg => x.kind === "NamedArg").map((x) => `${q(x.name)}: ${value(x.value)}`);
          return `${ident(a.target[0]!)}.set(await $.ask(${where()}, ${q(fn)}, { ${body.join(", ")} }))`;
        }
        const from = answers(a);
        if (from) return `${ident(a.target[0]!)}.set(await $.askAction(${q(from.name)})(${givenTo(from)}))`;
        return `${ident(a.target[0]!)}.set(${value(a.value)})`;
      }
      case "Do":
        if (ACCOUNT.includes(a.name)) return `await $.${a.name}(${where()}${a.with ? `, ${value(a.with)}` : ""})`;
        return DOINGS.includes(a.name) && a.with
          ? `$.${a.name === "open" ? "openApp" : a.name === "remove" ? "uninstall" : a.name}(${value(a.with)})`
          : `$.toast(${q(`"${a.name}" isn't something Glide can do yet.`)})`;
      case "Call":
        if (plugged.has(a.name)) { // → Confetti, → Share("Look", link): the plugin's JavaScript does it
          return `await $.useAction(${q(a.name)})(${givenTo(a)})`;
        }
        if (a.name === "Toast") return `$.toast($.str(${a.args[0] && a.args[0].kind !== "NamedArg" ? value(a.args[0]) : '""'}))`;
        if (a.name === "Notify") { // → Notify("Water", "Time for a glass")
          const said = a.args.filter((x) => x.kind !== "NamedArg");
          const later = a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg" && (x.name === "in" || x.name === "at"));
          const both = `$.str(${said[0] ? value(said[0]) : '""'}), $.str(${said[1] ? value(said[1]) : '""'})`;
          if (later.length) return `await $.notifyLater(${both}, { ${later.map((x) => `${q(x.name)}: ${value(x.value)}`).join(", ")} })`;
          return `$.notify(${both})`;
        }
        if (a.name === "Sheet") { // → Sheet {popup, drop}: its looks go on the Sheet itself
          const looks = (a.styles ?? []).filter((x): x is A.Ref => x.kind === "Ref").map((x) => x.path.join(".")).filter((w) => w === "popup" || w === "drop");
          return `$.sheet(() => [${kids(a.args, 3).join(", ")}]${looks.length ? `, ${JSON.stringify(looks.map((w) => `g-${w}`))}` : ""})`;
        }
        if (onPhone(a)) { // → Add(notes, text: note), Change(notes, note.id, done: true), Delete(notes, note.id)
          if (a.each) { // Change(each rock in rocks if …, y: rock.y + 1), Delete(each rock in rocks if …)
            const it = ident(a.each.item), test = `(${it}) => ${a.each.filter ? condition(a.each.filter) : "true"}`;
            const now = a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg").map((x) => `${q(x.name)}: ${value(x.value)}`).join(", ");
            return a.name === "Change" ? `$.changeEach(${value(a.each.source).replace(/\(\)$/, "")}, ${test}, (${it}) => ({ ${now} }))` : `$.deleteEach(${value(a.each.source).replace(/\(\)$/, "")}, ${test})`;
          }
          const list = ident((a.args[0] as A.Ref).path[0]!);
          const row = `{ ${a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg").map((x) => `${q(x.name)}: ${value(x.value)}`).join(", ")} }`;
          const other = a.args.slice(1).find((x) => x.kind !== "NamedArg");
          if (a.name === "Add") return `$.addTo(${list}, ${row}${other ? ", true" : ""})`;
          return a.name === "Change" ? `$.changeIn(${list}, ${other ? value(other) : "undefined"}, ${row})` : `$.deleteFrom(${list}, ${other ? value(other) : "undefined"}${a.args.some((x) => x.kind === "NamedArg") ? `, ${row}` : ""})`;
        }
        if (a.name === "Add" || a.name === "Save") { // Save: add the row, or change it if it's already there (same key)
          const name = a.args[0]?.kind === "Text" ? a.args[0].value : "";
          const row = a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg").map((x) => `${q(x.name)}: ${value(x.value)}`);
          return `await $.addRow(${where()}, ${q(name)}, { ${row.join(", ")} }${a.name === "Save" ? ", true" : ""})`;
        }
        if (a.name === "Change" || a.name === "Delete") { // the row whose id is the second value
          const name = a.args[0]?.kind === "Text" ? a.args[0].value : "";
          const which = a.args[1] && a.args[1].kind !== "NamedArg" ? value(a.args[1]) : "undefined";
          if (a.name === "Delete") return `await $.deleteRow(${where()}, ${q(name)}, ${which})`;
          const row = a.args.slice(2).filter((x): x is A.NamedArg => x.kind === "NamedArg").map((x) => `${q(x.name)}: ${value(x.value)}`);
          return `await $.changeRow(${where()}, ${q(name)}, ${which}, { ${row.join(", ")} })`;
        }
        return "";
    }
  };
  const action = (a: A.Action): string => {
    const steps = a.kind === "Chain" ? a.steps : [a];
    const caught = a.kind === "Chain" ? a.catch : undefined;
    if (steps.some(waits)) return `$.attempt(async () => { ${steps.map(step).join("; ")} }${caught ? `, () => { ${step(caught).replace(/^await /, "")} }` : ""})`;
    const body = steps.map(step).join("; ");
    return caught ? `try { ${body} } catch { ${step(caught)} }` : body;
  };

  // ── Looks ({ }) ───────────────────────────────────────────
  const opts = (c: { name?: string; line: number; styles?: A.Style[]; action?: A.Action }, extra: string[] = []) => {
    const cls: string[] = [], style: Record<string, string> = {};
    const text = c.name === "Text" || c.name === "Title" || c.name === "Link";
    const paint = (color: string, amount?: number) => { // amount: the 70 of {teal 70%}
      if (amount !== undefined && amount < 100) color = `color-mix(in srgb, ${color} ${amount}%, transparent)`;
      if (c.name === "Button") { style.background = color; style.color = amount !== undefined && amount <= 70 ? "var(--g-text)" : "#fff"; } // a pale button takes the page's own ink
      else if (c.name === "Badge") style["--g-badge"] = style["--g-badge-text"] = color;
      else if (c.name === "Meter") style["--g-meter"] = color;
      else if (c.name === "Card") { style["--g-tint"] = color; cls.push("g-tinted"); } // a colored Card: tinted glass
      else style.color = color;
    };
    let side = "", room = "", across = 0, down = 0;
    const has = (word: string) => c.styles?.some((s) => s.kind === "Ref" && s.path.join(".") === word);
    for (const s of c.styles ?? []) {
      if (s.kind === "Ref") {
        const w = s.path.join(".");
        if (w === "small" && c.name === "Button") cls.push("g-compact"); // a compact pill, sized by its own look
        else if (SIZES.includes(w)) style["font-size"] = `var(--g-${w})`;
        else if (SIDES.includes(w)) side = w;
        else if (CORNERS.includes(w)) cls.push("g-corner", ...w.split(" ").map((x) => `g-at-${x}`));
        else if (w === "bold" && s.amount) style["font-weight"] = String(400 + Math.round(s.amount.value * 3)); // 0% is normal, 100% is bold
        else if (w === "bold") cls.push("g-bold");
        else if (w === "money" || w === "clock") cls.push("g-figures");
        else if (w === "ghost") cls.push("g-ghost");
        else if (w === "number") cls.push("g-number");
        else if (w === "tall") cls.push("g-tall");
        else if (w === "ring") cls.push("g-ring");
        else if (w === "private") cls.push("g-private"); // an Input that shows dots, not what's typed
        else if (MOTION_WORDS.includes(w)) cls.push(`g-${w}`);
        else if (LAYOUT_WORDS.includes(w)) cls.push(`g-${w === "row" ? "across" : w}`);
        else if (w === "spin") { /* Model reads it itself */ }
        else if (s.amount && s.amount.value < 100 && text) paint(w === "gray" ? "var(--g-muted)" : w === "teal" ? "var(--g-teal-ink, var(--g-teal))" : `color-mix(in srgb, var(--g-${w}) var(--g-ink), var(--g-ink-to))`, s.amount.value); // words keep the shade that reads well
        else if (w === "gray" && c.name !== "Button" && c.name !== "Badge" && c.name !== "Meter") cls.push("g-gray");
        else if (w === "teal" && c.name === "Button" && !(s.amount && s.amount.value < 100)) { /* teal is already the Button's color */ }
        else paint(`var(--g-${w})`, s.amount?.value);
      } else if (s.kind === "Color") paint(s.value, s.amount?.value);
      else if (s.kind === "Number") style["font-size"] = `${s.value}px`;
      else if (s.kind === "NamedArg" && s.name === "size" && s.value.kind === "Number") {
        const { value, unit } = s.value;
        if (c.name === "Image" && !["icon", "round", "whole"].some((k) => has(k))) { style.width = unit ? `${value}%` : `${value}px`; style["max-width"] = "100%"; } // a picture: how wide
        else style["font-size"] = `${unit ? Math.round(value * 16) / 100 : value}px`; // 100% is normal words
      }
      else if (s.kind === "NamedArg" && s.name === "space" && s.value.kind === "Number") room = `${s.value.value}px`;
      else if (s.kind === "NamedArg" && s.name === "move" && s.value.kind === "Join") {
        const [way, by] = s.value.parts, to = way?.kind === "Ref" ? way.path.join(".") : "", n = by?.kind === "Number" ? by.value : 0;
        if (to === "left" || to === "right") across += to === "left" ? -n : n; else down += to === "up" ? -n : n;
      }
      else if (s.kind === "NamedArg" && s.name === "board" && s.value.kind === "Number") { cls.push("g-board"); style["--g-board"] = String(s.value.value); }
      else if (s.kind === "NamedArg" && s.name === "down" && s.value.kind === "Number") style["--g-down"] = String(s.value.value); // Card {board: 3}
      else if (s.kind === "NamedArg" && s.value.kind === "Ref") {
        const v = s.value.path.join(".");
        cls.push(s.name === "animate" ? `g-animate-${v}` : s.name === "on" ? `g-on-${v}` : `g-${s.name}-${v}`);
      }
    }
    if (across || down) style.translate = `${across}px ${down}px`;
    if (room) { style.margin = room; style["max-width"] = `calc(100% - 2 * ${room})`; }
    if (side && c.name === "Card") cls.push(`g-holds-${side}`); // a Card: everything in it stands there
    else if (side) {
      style["text-align"] = side;
      if (c.name !== "Input") { // margins, so it works in a column and in a row
        style["margin-left"] = side === "left" ? room || "0px" : "auto";
        style["margin-right"] = side === "right" ? room || "0px" : "auto";
      }
    }
    const parts = [...extra];
    if (dev) parts.push(`line: ${c.line}`);
    if (cls.length) parts.push(`cls: ${JSON.stringify(cls)}`);
    if (Object.keys(style).length) parts.push(`style: ${JSON.stringify(style)}`);
    if (c.action) parts.push(`tap: () => { ${action(c.action)} }`);
    return `{ ${parts.join(", ")} }`;
  };

  // ── Components ────────────────────────────────────────────
  const pad = (n: number) => "  ".repeat(n);
  const named = (c: A.Call, n: string) => (c.args.find((a) => a.kind === "NamedArg" && a.name === n) as A.NamedArg | undefined)?.value;
  const positional = (c: A.Call) => c.args.filter((a): a is A.Expr => a.kind !== "NamedArg" && a.kind !== "Item" && !(a.kind === "Call" && COMPONENTS.has(a.name) && a.name !== "Data"));
  const isOption = (a: A.Expr, words: string[]) => a.kind === "Ref" && a.path.length === 1 && words.includes(a.path[0]!);

  /** The parts inside a container, as JavaScript expressions. */
  function kids(args: A.Arg[], depth: number): string[] {
    const list: string[] = [];
    for (const a of args) {
      if (a.kind === "Call" && COMPONENTS.has(a.name) && a.name !== "Data") list.push(node(a, depth));
      else if (a.kind === "Item") list.push(item(a, depth));
    }
    return list;
  }
  const block = (items: string[], depth: number) =>
    items.length ? `[\n${items.map((i) => pad(depth + 1) + i).join(",\n")},\n${pad(depth)}]` : "[]";

  /** `Account → /account` or `Saved apps → /saved`: a row that goes somewhere. */
  function item(it: A.Item, depth: number): string {
    const label = it.value.kind === "Ref" ? q(it.value.path.join("."))
      : it.value.kind === "Join" && it.value.parts.every((p) => p.kind === "Ref") ? q(it.value.parts.map((p) => (p as A.Ref).path.join(".")).join(" "))
      : value(it.value);
    const made = `$.Row(() => ${label}, ${opts(it)})`;
    return it.condition ? `$.when(() => ${condition(it.condition)}, () => [${made}])` : made;
  }

  function node(c: A.Call, depth: number): string {
    const made = build(c, depth);
    return c.condition ? `$.when(() => ${condition(c.condition)}, () => [${made}], ${q(c.name)})` : made;
  }

  function build(c: A.Call, depth: number): string {
    const pos = positional(c);
    if (c.name === "Swipe") { // Swipe(left) → lane is lane - 1
      return `$.Swipe(${q(pos[0]?.kind === "Ref" ? pos[0].path[0]! : "")}, () => { ${c.action ? action(c.action) : ""} })`;
    }
    // Image("rock.svg", x: 3, y: 5, size: 2) in a Card {board: 9}: where it stands, counted in squares
    if (c.name === "Image" && (named(c, "x") || named(c, "y"))) {
      const bare = build({ ...c, args: c.args.filter((a) => !(a.kind === "NamedArg" && ["x", "y", "size"].includes(a.name))) }, depth);
      return `$.place(${bare}, ${["x", "y", "size"].map((k) => getter(named(c, k) ?? { kind: "Number", value: 1, raw: "1", line: 0, col: 0, start: 0, end: 0 })).join(", ")})`;
    }
    if (c.name === "Every") { // Every("1 second") → left is left - 1
      return `$.Every(() => ${pos[0] ? value(pos[0]) : "1"}, () => { ${c.action ? action(c.action) : ""} })`;
    }
    switch (c.name) {
      case "Card":
      case "Sheet": {
        const flip = c.styles?.some((s) => s.kind === "Ref" && s.path.join(".") === "flip");
        return `$.${flip ? "Flip" : "Card"}(${opts(c)}, ${block(kids(c.args, depth), depth)})`;
      }
      case "List": {
        const swipe = pos.some((a) => isOption(a, ["tiles"])) ? `, "tiles"` : pos.some((a) => isOption(a, ["swipe"])) ? ", true" : "";
        if (c.each) {
          const src = c.each.source;
          const signalRef = src.path.length === 1 && signals.has(src.path[0]!) ? ident(src.path[0]!) : "null";
          const it = ident(c.each.item);
          const items = c.each.filter ? `() => $.only(${value(src)}, (${it}) => ${condition(c.each.filter)})` : getter(src);
          const other = c.args.find((a): a is A.Call => a.kind === "Call" && a.name === "Otherwise");
          const rest = c.args.filter((a) => a !== other);
          const none = other ? `, () => ${block(kids(other.args, depth + 1), depth + 1)}` : "";
          const rows = `$.each(${signalRef}, ${items}, (${it}) => ${block(kids(rest, depth + 1), depth + 1)}, true${none})`;
          return `$.List(${opts(c)}, [${rows}]${swipe})`;
        }
        return `$.List(${opts(c)}, ${block(kids(c.args, depth), depth)}${swipe})`;
      }
      case "Stars": {
        const v = pos.find((a) => !isOption(a, ["pick"]));
        if (pos.some((a) => isOption(a, ["pick"])) && v?.kind === "Ref") return `$.Stars(${getter(v)}, ${opts(c)}, ${ident(v.path[0]!)})`;
        return `$.Stars(${getter(v)}, ${opts(c)})`;
      }
      case "Link": {
        const to = named(c, "to");
        // to: "/first" is a screen in this app; anything else is a web address
        // Link(to: "https://…") with lines indented under it: the whole badge is the link
        const inside = kids(c.args, depth);
        return `$.Link(${pos[0] ? getter(pos[0]) : "undefined"}, ${getter(to)}, ${opts(c)}${inside.length ? `, ${block(inside, depth)}` : ""})`;
      }
      case "Title": case "Text": case "Badge": case "Button": {
        const look = c.styles?.find((s): s is A.Ref => s.kind === "Ref" && ["money", "clock"].includes(s.path.join(".")));
        shown = look && c.name !== "Button" ? look.path[0] as "money" | "clock" : "";
        const words = shown && pos[0] && pos[0].kind !== "Join" && pos[0].kind !== "Text" ? `() => $.${shown}(${value(pos[0])})` : getter(pos[0]);
        shown = "";
        return `$.${c.name}(${words}, ${opts(c)})`;
      }
      case "Image": {
        const src = pos.find((a) => !isOption(a, ["lazy"]));
        return `$.Image(${getter(src)}, ${getter(named(c, "about"))}, ${pos.some((a) => isOption(a, ["lazy"]))}, ${opts(c)}${named(c, "light") ? `, ${getter(named(c, "light"))}` : ""})`;
      }
      case "Scene": {
        const word = (x: A.Call) => (x.styles ?? []).filter((st): st is A.Ref => st.kind === "Ref").map((st) => st.path.join("."));
        const kindOf = (x: A.Call, dflt: string) => { const a = x.args.find((y) => y.kind === "Ref") as A.Ref | undefined; return a ? a.path[0]! : dflt; };
        const parts = c.args.filter((a): a is A.Call => a.kind === "Call").map((x) => {
          const w = word(x), spin = w.includes("spin");
          if (x.name === "Model") {
            const size = w.find((y) => SIZES.includes(y));
            return `{ kind: "model", src: ${getter(positional(x)[0])}, about: ${getter(named(x, "about"))}, spin: ${spin}${size ? `, size: ${q(size)}` : ""} }`;
          }
          if (x.name === "Light") {
            const color = (x.styles ?? []).map((st) => st.kind === "Color" ? st.value : st.kind === "Ref" && !SIZES.includes(st.path.join(".")) && st.path.join(".") !== "spin" ? `var(--g-${st.path.join(".")})` : "").find(Boolean);
            return `{ kind: "light", type: ${q(kindOf(x, "soft"))}${color ? `, color: ${q(color)}` : ""} }`;
          }
          if (x.name === "Camera") return `{ kind: "camera", type: ${q(kindOf(x, "orbit"))}, spin: ${spin} }`;
          return "";
        }).filter(Boolean);
        return `$.Scene(${getter(named(c, "about"))}, [${parts.join(", ")}], ${opts(c)})`;
      }
      case "Video": return `$.Video(${getter(pos[0])}, ${getter(named(c, "about"))}, ${opts(c)})`;
      case "Model": {
        const spin = (c.styles ?? []).some((x) => x.kind === "Ref" && x.path.join(".") === "spin");
        return `$.Model(${getter(pos[0])}, ${getter(named(c, "about"))}, ${spin}, ${opts(c)})`;
      }
      case "Input": {
        const v = pos.find((a) => a.kind === "Ref") as A.Ref | undefined;
        return `$.Input(${v ? ident(v.path[0]!) : "$.signal(\"\")"}, ${getter(named(c, "hint"))}, ${opts(c)})`;
      }
      case "Upload": { // Upload(shots, many, to: "listings", hint: "Add screenshots")
        const v = pos.find((a) => a.kind === "Ref" && !isOption(a, ["many", "video"])) as A.Ref | undefined;
        const to = named(c, "to");
        return `$.Upload(${where()}, ${v ? ident(v.path[0]!) : "$.signal(\"\")"}, ${q(to?.kind === "Text" ? to.value : "")}, ${pos.some((a) => isOption(a, ["many"]))}, ${pos.some((a) => isOption(a, ["video"]))}, ${getter(named(c, "hint"))}, ${opts(c)})`;
      }
      case "Toggle": {
        const label = pos.find((a) => a.kind !== "Ref");
        const v = pos.find((a) => a.kind === "Ref") as A.Ref | undefined;
        return `$.Toggle(${getter(label)}, ${v ? ident(v.path[0]!) : "$.signal(false)"}, ${opts(c)})`;
      }
      case "Choice": {
        const v = pos[0] as A.Ref | undefined;
        const choices = pos.slice(1).map((a) => a.kind === "Ref" ? q(a.path.join(".")) : value(a));
        return `$.Choice(${v?.kind === "Ref" ? ident(v.path[0]!) : "$.signal(\"\")"}, [${choices.join(", ")}], ${opts(c)})`;
      }
      case "Steps": {
        const names = pos.slice(1).map((a) => a.kind === "Ref" ? q(a.path.join(".")) : value(a));
        return `$.Steps(${getter(pos[0])}, [${names.join(", ")}], ${opts(c)})`;
      }
      case "Meter": { // Meter(balance, of: lastTopUp) {green}: a bar filled by how much of the whole there is
        const of = named(c, "of");
        return `$.Meter(${getter(pos[0])}, ${of ? getter(of) : "() => 100"}, ${opts(c)}${kids(c.args, depth).length ? `, ${block(kids(c.args, depth), depth)}` : ""})`;
      }
      case "Slides": { // Slides(every: 5) with Cards under it: they fade from one to the next
        const every = named(c, "every");
        const at = named(c, "at"); // Slides(every: 5, at: page): page keeps the slide showing, 1 for the first
        return `$.Slides(${every ? getter(every) : "() => 6"}, ${opts(c)}, ${block(kids(c.args, depth), depth)}${at?.kind === "Ref" ? `, ${ident(at.path[0]!)}` : ""})`;
      }
      case "Run": { // Run(myApp): the Glide in myApp, running
        const worked = named(c, "worked"); // Run(myApp, worked: goodApp): goodApp keeps the last code that worked
        return `$.Run(${getter(pos[0])}, ${opts(c)}${worked?.kind === "Ref" ? `, ${ident(worked.path[0]!)}` : ""})`;
      }
      case "Loader": return `$.Loader(${getter(pos[0])}, ${opts(c)})`;
      case "Divider": return `$.Divider(${opts(c)})`;
      case "Nav": {
        const top = pos.some((a) => isOption(a, ["top"]));
        const links = c.args.filter((a): a is A.Item => a.kind === "Item" && a.action?.kind === "Route").map((a) => {
          const label = a.value.kind === "Ref" ? a.value.path.join(".") : a.value.kind === "Text" ? a.value.value
            : a.value.kind === "Join" ? a.value.parts.map((p) => p.kind === "Ref" ? p.path.join(".") : p.kind === "Text" ? p.value : "").join(" ") : "";
          const show = a.condition ? `, show: () => ${condition(a.condition)}` : ""; // Learn → /learn if …: the link shows only while it's true
          return `{ label: ${q(label)}, path: ${q((a.action as A.Route).path)}${show}${dev ? `, line: ${a.line}` : ""} }`;
        });
        // Nav(top, …) with a Button on the line below: drawn as a button at the end of the bar, like "Get started"
        const extra = kids(c.args.filter((a) => a.kind === "Call"), 1);
        return `$.Nav(${q(top ? "top" : "bottom")}, [${links.join(", ")}], ${opts(c)}${extra.length ? `, [${extra.join(", ")}]` : ""})`;
      }
      case "Toast": return `$.Text(${getter(pos[0])}, ${opts(c)})`;
      case "Screen": return `$.Screen(${opts(c)}, ${block(kids(c.args, depth), depth)})`;
      default: return `$.Text(() => "", {})`;
    }
  }

  // ── The file ──────────────────────────────────────────────
  // Values first: `count is 0`, `apps is Data("…")`, then values Inputs and Toggles set up.
  for (const s of program.body) if (s.kind === "State") signals.set(s.name, s.value.kind === "Call" && s.value.name === "Data" ? value(s.value) : s.kept ? `$.remember(${q(s.name)}, () => ${value(s.value)}${s.kept === "day" ? ", true" : ""})` : `$.signal(${value(s.value)})`);
  // won if a is b: worked out each time it's read, so what shows it follows the values in it.
  for (const s of program.body) if (s.kind === "Rule") signals.set(s.name, `() => ${condition(s.when)}`);
  const findSelf = (n: unknown): void => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(findSelf);
    const c = n as A.Call;
    if (c.kind === "Call" && (c.name === "Input" || c.name === "Toggle" || c.name === "Upload"))
      for (const a of c.args) if (a.kind === "Ref" && a.path.length === 1 && !isName(a.path[0]!) && !signals.has(a.path[0]!) && !isOption(a, ["many", "video"]))
        signals.set(a.path[0]!, `$.signal(${c.name === "Toggle" ? "false" : c.name === "Upload" && c.args.some((x) => x.kind === "Ref" && isOption(x, ["many"])) ? "[]" : '""'})`);
    // Slides(every: 5, at: page): page starts on the first slide.
    if (c.kind === "Call" && c.name === "Slides") for (const a of c.args) if (a.kind === "NamedArg" && a.name === "at" && a.value.kind === "Ref" && a.value.path.length === 1 && !signals.has(a.value.path[0]!)) signals.set(a.value.path[0]!, "$.signal(1)");
    // Run(myApp, worked: goodApp): nothing has worked yet.
    if (c.kind === "Call" && c.name === "Run") for (const a of c.args) if (a.kind === "NamedArg" && a.name === "worked" && a.value.kind === "Ref" && a.value.path.length === 1 && !signals.has(a.value.path[0]!)) signals.set(a.value.path[0]!, '$.signal("")');
    // Stars(myStars, pick): no stars picked yet.
    if (c.kind === "Call" && c.name === "Stars" && c.args.some((a) => isOption(a, ["pick"])))
      for (const a of c.args) if (a.kind === "Ref" && a.path.length === 1 && !isOption(a, ["pick"]) && !isName(a.path[0]!) && !signals.has(a.path[0]!)) signals.set(a.path[0]!, "$.signal(0)");
    // Choice(category, All, Games): category starts on the first choice.
    const first = c.kind === "Call" && c.name === "Choice" ? c.args[0] : undefined;
    if (first?.kind === "Ref" && first.path.length === 1 && !isName(first.path[0]!) && !signals.has(first.path[0]!)) {
      const one = c.args[1];
      signals.set(first.path[0]!, `$.signal(${one && one.kind === "Ref" ? q(one.path.join(".")) : one && one.kind !== "NamedArg" && one.kind !== "Item" ? value(one) : '""'})`);
    }
    for (const v of Object.values(c)) if (v && typeof v === "object") findSelf(v);
  };
  findSelf(program.body);

  // Screens. Old style: the parts after a childless Screen(Home) belong to it.
  const screens: { name: string; parts: string[] }[] = [];
  const shared: string[] = [];
  const settings: Record<string, string> = {};
  const within: Record<string, string> = {};
  let open: { name: string; parts: string[] } | null = null;
  for (const s of program.body) {
    if (s.kind === "Setting") { if (s.value.kind === "Text") settings[s.name] = conf[s.name] ?? s.value.value; else if (s.value.kind === "Ref") settings[s.name] = s.value.path.join("."); continue; }
    if (s.kind === "State" || s.kind === "Rule") continue;
    if (s.kind === "Call" && s.name === "Screen") {
      const first = s.args[0];
      const name = first && first.kind === "Ref" ? first.path.join(".") : `Screen${screens.length + 1}`;
      open = { name, parts: [] };
      if (first && first.kind === "Ref" && first.with?.kind === "Ref") (open as { given?: string }).given = first.with.path[0];
      // Screen(Lists, in: Learn): the Nav lights up Learn while this screen is open
      const inside = s.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "in");
      if (inside?.value.kind === "Ref") within[name] = inside.value.path.join(".");
      else if (inside?.value.kind === "Text") within[name] = inside.value.value;
      screens.push(open);
      const inner = kids(s.args, 2);
      if (inner.length) open.parts.push(...inner);
      (open as { line?: number }).line = s.line;
      continue;
    }
    if (s.kind === "Call" && s.name === "Nav") { shared.push(node(s, 1)); continue; }
    const made = s.kind === "Item" ? item(s, 2) : node(s, 2);
    if (!open) { open = { name: "Home", parts: [] }; screens.push(open); }
    open.parts.push(made);
  }

  out.push("// Made by Flash from your Glide code. Don't edit this file: change the .glide file instead.");
  if (options.format === "module") out.push(`import * as $ from "@glide-dev/runtime";`);
  // Action(Confetti, from: "plugins/confetti/confetti.js"): bring in the plugin's JavaScript (a path from the project's folder, which glide run finds)
  (program.actions ?? []).forEach((a, i) => {
    if (options.format === "module") out.push(`import $action${i} from ${q("glide-file:" + a.from.replace(/^\.?\//, ""))};`, `$.addAction(${q(a.name)}, $action${i});`);
  });
  for (const [name, init] of signals) out.push(`const ${ident(name)} = ${init};`);
  out.push("const screens = {");
  for (const s of screens) {
    const line = (s as { line?: number }).line;
    const given = (s as { given?: string }).given;
    const made = `$.Screen(${dev && line ? `{ line: ${line} }` : "{}"}, ${block(s.parts, 1)})`;
    // Screen(App[app]): app is what came with → /app[…]. It's read once: going to another app builds the screen again.
    out.push(given ? `  ${q(s.name)}: () => { const $given = $.passed(), ${ident(given)} = () => $.latest($given); return ${made}; },` : `  ${q(s.name)}: () => ${made},`);
  }
  out.push("};");
  // given: screens that only make sense with a value (Screen(App[app])), so a bare link to one opens the first screen instead
  const needs = screens.filter((s) => (s as { given?: string }).given).map((s) => s.name);
  // titles: what the browser's tab says on each screen, once the app has an address: or a Screen has a title:
  const titled = !!settings.address || screens.length > 0 && program.body.some((s) => s.kind === "Call" && s.name === "Screen" && s.args.some((a) => a.kind === "NamedArg" && a.name === "title"));
  // The welcome opens at the first screen's address, to anyone new (search engines too), so it carries that title.
  const tabTitles = () => { const all = pages(program), to = Object.fromEntries(all.map((p) => [p.name, p.title])), home = all.find((p) => p.path === "/"); return settings.welcome && home ? { ...to, [settings.welcome]: home.title } : to; };
  const app = `{ screens, shared: () => ${block(shared, 1)}, settings: ${JSON.stringify(settings)}${needs.length ? `, given: ${JSON.stringify(needs)}` : ""}${Object.keys(within).length ? `, within: ${JSON.stringify(within)}` : ""}${titled ? `, titles: ${JSON.stringify(tabTitles())}` : ""} }`;
  out.push(options.format === "module" ? `export default ${app};` : `return ${app};`);
  return out.join("\n") + "\n";
}
