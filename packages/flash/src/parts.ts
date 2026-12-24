// Your own parts and plugin actions.
//
//   Part(Weather, city)              a new part called Weather that takes a city
//     Card {blue}
//       Title(city) {large}
//
//   Weather("Lagos")                 use it like any other part
//
//   Action(Confetti, from: "plugins/confetti/confetti.js")
//   Button("Party") → Confetti       an action whose code lives in a JavaScript file
//
// Before Glide is checked, every use of a Part is swapped for the lines it is made of,
// with its names (city) swapped for what was given ("Lagos"). Action lines are kept
// in program.actions so the checker and the code writer know them.

import type * as A from "./ast";
import type { Problem } from "./validator";

interface PartDef { name: string; params: string[]; body: A.Statement[]; at: A.Call }

const MAX_DEPTH = 12;

/** Swap every use of your own Parts for what they're made of. Changes `program` in place. */
export function expandParts(program: A.Program, builtIn: Set<string>): Problem[] {
  const problems: Problem[] = [];
  const report = (at: A.Pos, message: string) =>
    problems.push({ level: "error", message: `Line ${at.line}: ${message}`, line: at.line, col: at.col, start: at.start, end: at.end });
  const nameOnly = (c: A.Call): A.Pos => ({ line: c.line, col: c.col, start: c.start, end: c.start + c.name.length });

  const parts = new Map<string, PartDef>();
  const actions: NonNullable<A.Program["actions"]> = [];
  const rest: A.Statement[] = [];

  for (const s of program.body) {
    if (s.kind !== "Call" || (s.name !== "Part" && s.name !== "Action")) { rest.push(s); continue; }
    const head = s.args.slice(0, s.inner ?? s.args.length);
    const first = head[0];
    const name = first?.kind === "Ref" && first.path.length === 1 ? first.path[0]! : first?.kind === "Call" && !first.args.length ? first.name : "";
    if (!name || !/^[A-Z]/.test(name)) {
      report(nameOnly(s), s.name === "Part"
        ? `Part needs a name that starts with a capital letter first, like Part(Weather, city).`
        : `Action needs a name that starts with a capital letter first, like Action(Confetti, from: "plugins/confetti/confetti.js").`);
      continue;
    }
    if (builtIn.has(name)) { report(first!, `${name} is already one of Glide's own parts. Give yours another name, like My${name}.`); continue; }
    if (parts.has(name) || actions.some((x) => x.name === name)) { report(first!, `There are two parts called ${name}. Give one of them another name.`); continue; }
    if (s.name === "Action") {
      const from = s.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "from");
      if (from?.value.kind !== "Text" || !/\.m?js$/.test(from.value.value)) {
        report(nameOnly(s), `Action(${name}, …) needs the JavaScript file that does it, like Action(${name}, from: "plugins/${name.toLowerCase()}/${name.toLowerCase()}.js").`);
        continue;
      }
      // needs: mapKey, mapStyle — settings the app gives it in app.glide
      const asks = s.args.findIndex((a) => a.kind === "NamedArg" && a.name === "needs");
      const wanted = asks < 0 ? [] : [(s.args[asks] as A.NamedArg).value, ...s.args.slice(asks + 1)];
      const needs = wanted.flatMap((w) => w.kind === "Ref" && w.path.length === 1 && /^[a-z]\w*$/.test(w.path[0]!) ? [w.path[0]!] : []);
      if (needs.length !== wanted.length) { report(s.args[asks]!, `needs: lists the settings ${name} takes from app.glide. Each is one word starting with a small letter, like needs: mapKey.`); continue; }
      if (s.args.length > 2 + wanted.length || s.styles || s.action || s.condition) { report(nameOnly(s), `Action(${name}, from: "…") and needs: are all an Action line holds. What it does is in the JavaScript file.`); continue; }
      actions.push({ name, from: from.value.value, line: s.line, ...(needs.length ? { needs } : {}) });
      continue;
    }
    const params: string[] = [];
    let bad = false;
    for (const p of head.slice(1)) {
      if (p.kind === "Ref" && p.path.length === 1 && !p.with && /^[a-z]/.test(p.path[0]!)) {
        if (params.includes(p.path[0]!)) { report(p, `${name} takes "${p.path[0]}" twice. Give each value its own name.`); bad = true; }
        params.push(p.path[0]!);
      } else { report(p, `After the part's name come the names of what it takes, like Part(${name}, city, days). Each is one word starting with a small letter.`); bad = true; }
    }
    if (s.styles || s.action || s.condition) { report(nameOnly(s), `Put { }, → and if on the lines inside Part(${name}, …), or where you use ${name}.`); bad = true; }
    const body = s.args.slice(head.length) as A.Statement[];
    if (!body.length) { report(nameOnly(s), `Part(${name}) has nothing in it. Indent the lines it's made of under it.`); bad = true; }
    if (!bad) parts.set(name, { name, params, body, at: s });
  }
  program.body = rest;
  if (actions.length) program.actions = actions;
  if (!parts.size) { flagNested(program.body, report); return problems; }

  /** Copy a part's lines, with its names swapped for what was given. */
  const fill = <T>(n: T, given: Map<string, A.Expr>): T => {
    if (Array.isArray(n)) return n.map((x) => fill(x, given)) as T;
    if (!n || typeof n !== "object") return n;
    const o = n as unknown as A.Node;
    if (o.kind === "Ref" && given.has(o.path[0]!)) {
      const g = given.get(o.path[0]!)!;
      const more = o.path.slice(1);
      if (g.kind === "Ref") return { ...g, path: [...g.path, ...more], with: o.with ? fill(o.with, given) : g.with, line: o.line, col: o.col, start: o.start, end: o.end } as T;
      if (more.length) { report(o, `"${o.path[0]}" is a single value here, so ${o.path.join(".")} doesn't mean anything. Give the part a name of a thing, like a row from a list.`); return n; }
      return g as T;
    }
    if (o.kind === "Set" && given.has(o.target[0]!)) {
      const g = given.get(o.target[0]!)!;
      const target = g.kind === "Ref" ? [...g.path, ...o.target.slice(1)] : o.target;
      if (g.kind !== "Ref") report(o, `"${o.target[0]}" was given as a fixed value, so it can't be changed here. Give the part a value's name instead, like ${o.target[0]}: count.`);
      return { ...o, target, value: fill(o.value, given) } as T;
    }
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) copy[k] = fill(v, given);
    return copy as T;
  };

  const andIf = (a: A.Condition | undefined, b: A.Condition | undefined): A.Condition | undefined =>
    a && b ? { kind: "And", left: a, right: b, line: b.line, col: b.col, start: b.start, end: b.end } : a ?? b;

  /** The lines a use of a part becomes. */
  const use = (c: A.Call, def: PartDef, depth: number): A.Statement[] => {
    if (depth > MAX_DEPTH) { report(nameOnly(c), `${def.name} keeps using itself, so it never ends. Take ${def.name} out of its own Part.`); return []; }
    const said = c.args.slice(0, c.inner ?? c.args.length);
    const inside = c.args.slice(said.length);
    if (inside.length) report(inside[0]!, `${def.name} doesn't take lines inside it. Put them in Part(${def.name}, …) instead.`);
    const given = new Map<string, A.Expr>();
    const plain = said.filter((a) => a.kind !== "NamedArg") as A.Expr[];
    const needs = def.params.length ? `${def.name} takes ${def.params.length === 1 ? def.params[0] : `${def.params.length} values: ${def.params.slice(0, -1).join(", ")} and ${def.params[def.params.length - 1]}`}` : `${def.name} doesn't take any values`;
    if (plain.length > def.params.length) report(plain[def.params.length]!, `${needs}, but this gives it ${plain.length}.`);
    plain.forEach((a, i) => { if (def.params[i]) given.set(def.params[i]!, a); });
    for (const a of said) if (a.kind === "NamedArg") {
      if (!def.params.includes(a.name)) report(a, `${def.name} doesn't take "${a.name}:". ${needs}.`);
      else if (given.has(a.name)) report(a, `${def.name} was already given a ${a.name}.`);
      else given.set(a.name, a.value);
    }
    const missing = def.params.filter((p) => !given.has(p));
    if (missing.length) report(nameOnly(c), `${def.name} needs ${missing.length === 1 ? `a ${missing[0]}` : missing.join(" and ")}, like ${def.name}(${def.params.map((p) => p).join(", ")}).`);
    for (const p of missing) given.set(p, { kind: "Text", value: "", line: c.line, col: c.col, start: c.start, end: c.end });
    let lines = fill(def.body, given);
    if ((c.styles || c.action) && lines.length !== 1)
      report(nameOnly(c), `${def.name} is made of ${lines.length} lines, so { } and → have nowhere to go. Wrap them in one Card inside Part(${def.name}, …).`);
    if (lines.length === 1) {
      const only = lines[0]!;
      if (c.styles && only.kind === "Call") only.styles = [...(only.styles ?? []), ...c.styles];
      if (c.action && only.kind === "Call") {
        if (only.action) report(nameOnly(c), `${def.name} already does something when tapped. Take the → off here, or out of Part(${def.name}, …).`);
        else only.action = c.action;
      }
    }
    if (c.condition) for (const l of lines) if (l.kind === "Call" || l.kind === "Item") l.condition = andIf(c.condition, l.condition);
    lines = expand(lines, depth + 1);
    return lines;
  };

  /** Walk a list of lines (and everything inside them), swapping uses of parts as we go. */
  const expand = (list: A.Statement[], depth: number): A.Statement[] => {
    const out: A.Statement[] = [];
    for (const s of list) {
      if (s.kind === "Call" && parts.has(s.name)) { out.push(...use(s, parts.get(s.name)!, depth)); continue; }
      if (s.kind === "Call" && (s.name === "Part" || s.name === "Action")) { report(nameOnly(s), `${s.name}(…) goes at the start of a line on its own, not inside another part.`); continue; }
      inner(s, depth);
      out.push(s);
    }
    return out;
  };
  const inner = (n: unknown, depth: number): void => {
    if (Array.isArray(n)) { n.forEach((x) => inner(x, depth)); return; }
    if (!n || typeof n !== "object") return;
    const o = n as Record<string, unknown> & { kind?: string };
    if (o.kind === "Call") {
      const c = o as unknown as A.Call;
      c.args = expand(c.args as A.Statement[], depth) as A.Arg[];
      inner(c.each, depth); inner(c.action, depth); inner(c.condition, depth); inner(c.styles, depth);
      return;
    }
    for (const v of Object.values(o)) inner(v, depth);
  };

  program.body = expand(program.body, 0);
  return problems;
}

/** Part(…) and Action(…) found anywhere but the start of a line. */
function flagNested(n: unknown, report: (at: A.Pos, m: string) => void): void {
  if (Array.isArray(n)) { n.forEach((x) => flagNested(x, report)); return; }
  if (!n || typeof n !== "object") return;
  const o = n as A.Call;
  if (o.kind === "Call" && (o.name === "Part" || o.name === "Action"))
    report(o, `${o.name}(…) goes at the start of a line on its own, not inside another part.`);
  for (const v of Object.values(o)) flagNested(v, report);
}
