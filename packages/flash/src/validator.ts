// The validator: after the parser has read your code into a tree, this checks
// that it makes sense. Mistakes come back in plain English with the line number.
// "error" means Flash can't build it; "warning" means it builds, but read this.

import type * as A from "./ast";
import type { FlashError } from "./lexer";
import { COMPONENTS, COLORS } from "./parser";
export { COLORS };

export interface Problem extends FlashError { level: "error" | "warning" }
/** Where a value is set up: `count is 0`, `each app in apps`, or `Input(name)`. */
export interface Decl { name: string; line: number; start: number; end: number; how: "state" | "rule" | "each" | "input" | "passed" }
/** One place a value is used, and where it was set up (for hover in Sandbox). */
export interface Use { name: string; start: number; end: number; decl: Decl }
export interface CheckReport { problems: Problem[]; uses: Use[]; decls: Decl[] }

// ── What Glide knows (spec sections 4, 5 and 8) ─────────────
export const SIZES = ["small", "normal", "large", "huge", "giant"];
/** Where a part stands: {left}, {center} or {right}. On a Card, where everything inside it stands. */
export const SIDES = ["left", "center", "right"];
/** Pinned to a corner of its Card, or of the screen: {top right}. */
export const CORNERS = ["top left", "top right", "bottom left", "bottom right"];
const CORNERED = ["Text", "Title", "Badge", "Button", "Link", "Image", "Card", "Stars"];
const SIDED = ["Text", "Title", "Badge", "Button", "Link", "Image", "Card", "Stars", "Choice", "Input"];
/** 3D-looking motion, CSS only: lean toward the finger, turn over, float while scrolling. */
export const MOTION_WORDS = ["tilt", "flip", "depth"];
export const MODEL_WORDS = ["spin"];
/** Layout looks: {icon} makes an Image a rounded app icon, {row} lays a Card's parts side by side, {tiles} sets a Choice out as a grid of tiles,
 *  {code} shows a Card's Texts as numbered lines of Glide, {phone} makes a Card look like a phone with an app inside,
 *  {drop} gives a Card, Button, Input, Badge or Sheet one sharp top-right corner like the tip of a drop, {outline} draws a Title's letters as outlines,
 *  {receipt} makes a Card a dashed receipt with a line under each row, {popup} opens a Sheet in the middle of the screen,
 *  {columns} puts a Card's parts in two columns on a wide screen, {orb} puts a soft glowing ball of the Card's color in its corner,
 *  {story} makes a Card a tall story: the glow, its first icon up in the corner, the headline, and its last row at the bottom,
 *  {wide} shows a part only on a wide window (900px and up), for extras a phone has no room for,
 *  {live} puts a small glowing dot in the accent color before a Text, for a line that is about right now (today's date),
 *  {initials} makes a Badge of a name a round badge with its first letters, like "TA" for Tola Ade,
 *  {stay} keeps a Sheet open when a Button in it is tapped, for a step before the last ("Email me a code"). */
export const LAYOUT_WORDS = ["icon", "row", "sticky", "clear", "round", "tiles", "whole", "code", "phone", "drop", "outline", "receipt", "popup", "columns", "orb", "story", "wide", "initials", "stay", "backdrop", "side", "live", "sign", "copy"];
export const STYLE_WORDS = [...SIZES, ...COLORS, ...SIDES, ...CORNERS, "bold", "ghost", "private", "money", "clock", "number", "tall", "ring", ...MOTION_WORDS, ...MODEL_WORDS, ...LAYOUT_WORDS];
export const ANIMATIONS = ["fade", "slide-up", "pop"];
/** The word: settings inside { }, and the words each one takes. */
export const MOTIONS: Record<string, string[]> = { animate: ANIMATIONS, hover: ["lift", "glow", "none"], tap: ["press", "none"], on: ["scroll"] };
/** Data("apps") names a table: one plain word. "data/apps.json" or "https://…" is a file or an address. */
export const isTable = (s: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
export const SETTINGS = ["name", "about", "icon", "theme", "font", "headings", "install", "welcome", "supabase", "supabaseKey", "server", "layout", "glow", "motion", "color", "address"];
const LAYOUTS = ["app", "narrow", "site"];
const GLOWS = ["bright", "soft", "none"];
const MOTION_LEVELS = ["calm", "lively"];
const THEMES = ["dark", "light", "auto"];
const INSTALLS = ["auto", "off"];
/** The word: settings each component understands inside ( ). */
export const NAMED: Record<string, string[]> = { Screen: ["fallback", "in", "title", "about"], Input: ["hint"], Image: ["about", "fallback", "light", "x", "y", "size"], Model: ["about"], Video: ["about"], Upload: ["to", "hint"], Scene: ["about"], Data: ["where", "sort", "by", "first"], Meter: ["of"], Link: ["to"], Slides: ["every", "at"], Run: ["worked"] };
/** Plain words a component takes as an option, not a value. */
const OPTIONS: Record<string, string[]> = { Nav: ["bottom", "top"], Image: ["lazy"], List: ["swipe", "tiles"], Light: ["sun", "soft"], Camera: ["orbit", "still"], Data: ["newest", "highest", "one"], Upload: ["many", "video"], Stars: ["pick"] };
/** Components whose plain name argument is the value they change by themselves. */
const SELF_CHANGING = new Set(["Input", "Toggle", "Choice", "Upload"]);
const LITERALS = new Set(["true", "false", "empty"]);
/** Values Glide keeps for you. installed: the apps install[…] has added, kept on the phone. unfinished: the ones not on the home screen yet. */
export const BUILT_IN = new Set(["installed", "unfinished", "signedIn", "me", "today", "yesterday"]);
/** Signing in with an emailed code: → sendCode[email], → signIn[code], → signOut. Needs supabase: and supabaseKey:. */
export const ACCOUNT = ["sendCode", "signIn", "signOut"];
/** What → can do to a thing: install[app] adds it to installed, open[app] opens its url, remove[app] takes it out, guide[app] shows its install steps again. */
export const DOINGS = ["install", "open", "remove", "guide"];
const FILE = /\.(png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf)$/i;
const MAX_ANIMATIONS = 2;

/** How many single-letter edits turn a into b. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length]!;
}

/** The closest known word, if it's close enough to be a typo. */
export function suggest(word: string, known: Iterable<string>): string | undefined {
  const w = word.toLowerCase();
  let best: string | undefined, bestD = Infinity;
  for (const k of known) {
    const d = distance(w, k.toLowerCase());
    if (d < bestD) { best = k; bestD = d; }
  }
  const limit = word.length <= 3 ? 1 : word.length <= 6 ? 2 : 3;
  return bestD <= limit ? best : undefined;
}

/** Keys that open everything. An app's code can be read by anyone who opens it, so these never go in one. */
const SECRET = /^(sk|rk)[-_]|^sb_secret_|^gh[pousr]_|^github_pat_|^xox[abp]-|^AKIA[0-9A-Z]{16}$|-----BEGIN|c2VydmljZV9yb2xl|service_role/;
const isName = (s: string) => /^\p{Lu}/u.test(s); // Home, Error, Account: screen names and labels
const list = (xs: string[]) => xs.length === 1 ? xs[0]! : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

export function validate(program: A.Program): CheckReport {
  const problems: Problem[] = [];
  const uses: Use[] = [];
  const decls: Decl[] = [];
  let animations = 0;
  const plugged = new Set((program.actions ?? []).map((a) => a.name));

  const report = (level: Problem["level"], at: A.Pos, message: string) =>
    problems.push({ level, message: `Line ${at.line}: ${message}`, line: at.line, col: at.col, start: at.start, end: at.end });
  const mean = (word: string, known: Iterable<string>) => {
    const s = suggest(word, known);
    return s ? ` Did you mean ${s}?` : "";
  };

  // 1. Values set up anywhere in the file can be used anywhere (order doesn't matter).
  const global = new Map<string, Decl>();
  const declare = (scope: Map<string, Decl>, d: Decl) => { scope.set(d.name, d); decls.push(d); };
  for (const s of program.body) {
    if (s.kind !== "State" && s.kind !== "Rule") continue;
    const before = global.get(s.name);
    if (before) report("error", s, `${s.name} is set up twice (line ${before.line} and line ${s.line}). ${s.kind === "Rule" || before.how === "rule" ? "Keep one, or give one of them another name." : `Keep one, and use → ${s.name} is … to change it.`}`);
    else declare(global, { name: s.name, line: s.line, start: s.start, end: s.start + s.name.length, how: s.kind === "Rule" ? "rule" : "state" });
  }
  // Input(name) and Toggle("Dark mode", darkMode) set up their value by themselves.
  const findSelfChanging = (n: unknown): void => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(findSelfChanging);
    const node = n as A.Call;
    // Stars(myStars, pick): tapping a star sets myStars, so pick makes Stars set up its value too.
    const picks = node.kind === "Call" && node.name === "Stars" && node.args.some((a) => a.kind === "Ref" && a.path.length === 1 && a.path[0] === "pick");
    if (node.kind === "Call" && (SELF_CHANGING.has(node.name) || picks))
      for (const a of node.args)
        if (a.kind === "Ref" && a.path.length === 1 && !isName(a.path[0]!) && !global.has(a.path[0]!) && !OPTIONS[node.name]?.includes(a.path[0]!))
          declare(global, { name: a.path[0]!, line: a.line, start: a.start, end: a.end, how: "input" });
    // Input(won) and the like change their value, and a value that works itself out can't be changed.
    if (node.kind === "Call" && (SELF_CHANGING.has(node.name) || picks)) {
      const own = node.args.find((a): a is A.Ref => a.kind === "Ref" && a.path.length === 1 && !isName(a.path[0]!) && !OPTIONS[node.name]?.includes(a.path[0]!));
      const d = own && global.get(own.path[0]!);
      if (own && d?.how === "rule") report("error", own, `${node.name} changes its value, but ${d.name} works itself out from line ${d.line}. Give ${node.name} a value of its own.`);
    }
    // Slides(every: 5, at: page): the slides keep their place in page, so at: sets up its value too.
    if (node.kind === "Call" && node.name === "Slides")
      for (const a of node.args)
        if (a.kind === "NamedArg" && a.name === "at" && a.value.kind === "Ref" && a.value.path.length === 1 && !isName(a.value.path[0]!) && !global.has(a.value.path[0]!))
          declare(global, { name: a.value.path[0]!, line: a.value.line, start: a.value.start, end: a.value.end, how: "input" });
    // Run(myApp, worked: goodApp): Run keeps the last Glide that worked in goodApp.
    if (node.kind === "Call" && node.name === "Run")
      for (const a of node.args)
        if (a.kind === "NamedArg" && a.name === "worked" && a.value.kind === "Ref" && a.value.path.length === 1 && !isName(a.value.path[0]!) && !global.has(a.value.path[0]!))
          declare(global, { name: a.value.path[0]!, line: a.value.line, start: a.value.start, end: a.value.end, how: "input" });
    for (const v of Object.values(node)) if (v && typeof v === "object") findSelfChanging(v);
  };
  findSelfChanging(program.body);

  // won if won, or two that wait for each other, would never finish.
  const rules = new Map(program.body.filter((s): s is A.Rule => s.kind === "Rule").map((s) => [s.name, s]));
  const looksAt = (n: unknown, found = new Set<string>()): Set<string> => {
    if (Array.isArray(n)) n.forEach((x) => looksAt(x, found));
    else if (n && typeof n === "object") {
      if ((n as A.Ref).kind === "Ref") found.add((n as A.Ref).path[0]!);
      Object.values(n).forEach((x) => looksAt(x, found));
    }
    return found;
  };
  for (const r of rules.values()) {
    const seen = new Set<string>();
    const follow = (name: string): boolean => [...looksAt(rules.get(name)!.when)].some((x) => x === r.name || (rules.has(x) && !seen.has(x) && (seen.add(x), follow(x))));
    if (follow(r.name)) report("error", r, `${r.name} looks at itself, so it can never be worked out. Use other values after if.`);
  }

  // 2. Walk the tree.
  const value = (e: A.Expr, scope: Map<string, Decl>): void => {
    switch (e.kind) {
      case "Ref": {
        const whole = e.path.join(".");
        const head = e.path[0]!;
        if (e.with) value(e.with, scope);
        if (isName(head) || LITERALS.has(whole) || FILE.test(whole)) return;
        const d = scope.get(head);
        if (!d && BUILT_IN.has(head)) return;
        if (d) { uses.push({ name: head, start: e.start, end: e.start + head.length, decl: d }); return; }
        const s = suggest(head, scope.keys());
        report("error", e, s
          ? `I can't find "${head}". Did you mean ${s}?`
          : `I can't find "${head}". Set it up first, like ${head} is 0, or use it inside List(each ${head} in …).`);
        return;
      }
      case "Join": return e.parts.forEach((p) => value(p, scope));
      case "Fallback": value(e.value, scope); value(e.fallback, scope); return;
      case "Math": value(e.left, scope); value(e.right, scope); return;
      case "Negate": return value(e.value, scope);
      case "Call":
        if (e.name === "Random") { report("error", { ...e, end: e.start + 6 }, `Random picks once, so keep what it picked in a value first, like dice is Random(1, 6), then show dice.`); return; }
        if (e.name === "Find") { find(e, scope); return; }
        return call(e, scope);
      case "Number":
        if (e.unit) report("error", e, unitMessage(e));
        return;
    }
  };

  /** dice is Random(1, 6), → word is Random(words) */
  /** Find(each spot in path if spot.step is 5): the first one that fits */
  const find = (e: A.Call, scope: Map<string, Decl>): unknown => {
    if (!e.each || !e.each.filter || e.args.length) return report("error", { ...e, end: e.start + 4 }, `Find needs a list and what to look for, like chosen is Find(each note in notes if note.id is openNote).`);
    return pick(e, scope);
  };
  const pick = (e: A.Call, scope: Map<string, Decl>): unknown => {
    if (e.each) { // Random(each rock in rocks if rock.y is 1)
      value(e.each.source, scope);
      const inner = new Map(scope);
      declare(inner, { name: e.each.item, line: e.each.line, start: e.each.start, end: e.each.end, how: "each" });
      if (e.each.filter) condition(e.each.filter, inner);
      return;
    }
    const from = e.args.filter((a): a is A.Expr => a.kind !== "NamedArg" && a.kind !== "Item");
    if (!from.length || from.length !== e.args.length) return report("error", { ...e, end: e.start + 6 }, `Random needs what to pick from: two numbers, like Random(1, 6), some words, like Random("Heads", "Tails"), or a list.`);
    if (from.length === 1 && from[0]!.kind !== "Ref") return report("error", from[0]!, `Random needs more than one thing to pick from, like Random(1, 6) or Random("Heads", "Tails").`);
    from.forEach((x) => value(x, scope));
  };
  const unitMessage = (n: A.NumberLit) => n.unit === "px"
    ? `Sizes don't use px. Write {size: ${n.value}} or {large}.`
    : n.unit === "%" ? `Say what the ${n.raw} is for, like {size: ${n.raw}}${n.value <= 100 ? `, {teal ${n.raw}} or {bold ${n.raw}}` : ""}.`
    : `Sizes are plain numbers in Glide. Write {size: ${n.value}} instead of {${n.raw}}.`;
  /** The 70% of {teal 70%}: a percent from 1 to 100. */
  const amount = (word: string, n: A.NumberLit | undefined) => {
    if (!n) return;
    if (n.unit !== "%") report("error", n, `Did you mean {${word} ${n.value}%}? With a comma, {${word}, size: ${n.value}} sets the size too.`);
    else if (n.value < 1 || n.value > 100) report("error", n, `${word} goes from 1% to 100%, and 100% is ${word === "bold" ? "as thick as bold gets" : "the full color"}. Write {${word}} for all of it, or less, like {${word} 70%}.`);
  };

  /** `Home → /` or `Saved apps → /saved`: the words before → are a label, not values. */
  const isLabel = (e: A.Expr): boolean => e.kind === "Ref" ? true : e.kind === "Join" && e.parts.every((p) => p.kind === "Ref");

  /** Words on a line of their own, in no part: App "Water", or just "Hello". They'd show nothing, so say where they go. */
  const stray = (e: A.Expr) => {
    const parts = e.kind === "Join" ? e.parts : [e];
    const words = parts.find((p): p is Extract<A.Expr, { kind: "Text" }> => p.kind === "Text")?.value;
    const first = parts[0]?.kind === "Ref" ? parts[0].path.join(".") : "";
    if (words !== undefined && /^(app|name|title)$/i.test(first)) report("error", e, `To name your app, write name: "${words}".`);
    else if (words !== undefined) report("error", e, `This line doesn't say how to show "${words}". Put it in a part, like Text("${words}").`);
    else report("error", e, `This line doesn't do anything yet. To show something, put it in a part, like Text(${first || '"Hello"'}).`);
  };
  const item = (it: A.Item, scope: Map<string, Decl>) => {
    if (!(it.action && isLabel(it.value))) value(it.value, scope);
    if (it.action) action(it.action, scope);
    if (it.condition) condition(it.condition, scope);
  };

  /** {size: 30}, {size: 150%}, {space: 20} and {move: left 20} */
  const measure = (s: A.NamedArg) => {
    const v = s.value;
    if (s.name === "move") {
      const [way, by] = v.kind === "Join" && v.parts.length === 2 ? v.parts : [v, undefined];
      const to = way?.kind === "Ref" ? way.path.join(".") : "";
      if (!["left", "right", "up", "down"].includes(to)) report("error", v, `move: needs a way and how far: left, right, up or down, like {move: left 20}.`);
      else if (by?.kind !== "Number" || by.value <= 0 || by.value > 500) report("error", v, `Say how far to move it, from 1 to 500, like {move: ${to} 20}.`);
      else if (by.unit) report("error", by, `How far to move is a plain number. Write {move: ${to} ${by.value}}.`);
      return;
    }
    const word = v.kind === "Ref" ? v.path.join(".") : "";
    if (s.name === "size" && SIZES.includes(word)) return report("error", s, `${word} already says it's a size. Write {${word}}.`);
    if (v.kind !== "Number") return report("error", v, s.name === "size" ? `size: needs a number, like {size: 30}, or a percent of normal words, like {size: 150%}.` : `space: needs a number, like {space: 20}.`);
    if (s.name === "space") {
      if (v.unit) report("error", v, `space: is a plain number. Write {space: ${v.value}}.`);
      else if (v.value > 200) report("error", v, `That's too much room for a phone. space: goes from 0 to 200, like {space: 20}.`);
    } else if (v.unit && v.unit !== "%") report("error", v, v.unit === "px" ? `Sizes don't use px. Write {size: ${v.value}}.` : `size: takes a number or a percent. Write {size: ${v.value}} or {size: 150%}.`);
    else if (v.unit ? v.value < 10 || v.value > 1000 : v.value < 1 || v.value > 1000) report("error", v, v.unit ? `size: goes from 10% to 1000%, and 100% is normal words.` : `size: goes from 1 to 1000. Normal words are 16.`);
  };

  const style = (c: A.Call, s: A.Style, scope: Map<string, Decl>) => {
    switch (s.kind) {
      case "Ref": {
        const word = s.path.join(".");
        if (STYLE_WORDS.includes(word)) {
          amount(word, s.amount);
          if (CORNERS.includes(word)) {
            const other = c.styles?.find((o, i) => o.kind === "Ref" && (SIDES.includes(o.path.join(".")) || CORNERS.includes(o.path.join(".")) && i < c.styles!.indexOf(s)));
            if (other?.kind === "Ref") report("error", s, `A part can only be in one place. Keep {${word}} or {${other.path.join(".")}}, not both.`);
            else if (!CORNERED.includes(c.name)) report("warning", s, `${word} pins words, a Button or a picture to a corner, so it does nothing on ${c.name}.${COMPONENTS.has(c.name) ? ` Put it on a Card {${word}} around it.` : ""}`);
          }
          if (SIDES.includes(word) && !SIDED.includes(c.name)) report("warning", s, `${word} puts words, a Button or a picture on one side, so it does nothing on ${c.name}.${COMPONENTS.has(c.name) ? ` Put it on a Card {${word}} around it.` : ""}`);
          if (word === "number" && c.name !== "Input") report("warning", s, `number gives an Input the number keys, so it does nothing on ${c.name}.`);
          if (word === "tall" && c.name !== "Input") report("warning", s, `tall gives an Input room for many lines, so it does nothing on ${c.name}.`);
          if (word === "ring" && c.name !== "Meter") report("warning", s, `ring makes a Meter round, so it does nothing on ${c.name}.`);
          if (word === "private" && c.name !== "Input") report("warning", s, `private hides what's typed in an Input, so it does nothing on ${c.name}.`);
          if ((word === "money" || word === "clock") && c.name !== "Text" && c.name !== "Title" && c.name !== "Badge") report("warning", s, `${word} is a way to write a number, so it does nothing on ${c.name}. Put it on a Title, Text or Badge.`);
          if (word === "ghost" && c.name !== "Button") report("warning", s, `ghost only changes how a Button looks, so it does nothing on ${c.name}.`);
          if (word === "spin" && c.name !== "Model" && c.name !== "Camera") report("warning", s, `spin turns a 3D Model (or a Scene's Camera), so it does nothing on ${c.name}.`);
          if (word === "icon" && c.name !== "Image") report("warning", s, `icon makes an Image look like an app icon, so it does nothing on ${c.name}.`);
          if (word === "row" && c.name !== "Card") report("warning", s, `row lays a Card's parts side by side, so it does nothing on ${c.name}. Put it on a Card.`);
          if (word === "code" && c.name !== "Card" && c.name !== "Input") report("warning", s, `code shows Glide: on a Card its Texts become lines of Glide, on an Input you type Glide. It does nothing on ${c.name}.`);
          if (word === "phone" && c.name !== "Card") report("warning", s, `phone makes a Card look like a phone, so it does nothing on ${c.name}. Put it on a Card.`);
          if (word === "clear" && c.name !== "Card") report("warning", s, `clear takes the glass off a Card, so it does nothing on ${c.name}. Put it on a Card.`);
          if (word === "round" && c.name !== "Image") report("warning", s, `round makes an Image a circle, like a profile photo, so it does nothing on ${c.name}.`);
          if (word === "whole" && c.name !== "Image") report("warning", s, `whole shows a whole picture without cropping it, so it does nothing on ${c.name}. Put it on an Image.`);
          if (word === "tiles" && c.name !== "Choice") report("warning", s, `tiles sets a Choice out as a grid of tiles, so it does nothing on ${c.name}. For a List, write List(each app in apps, tiles).`);
          if (word === "drop" && !["Card", "Button", "Input", "Badge", "Sheet"].includes(c.name)) report("warning", s, `drop gives a Card, Button, Input, Badge or Sheet a pointed corner, so it does nothing on ${c.name}.`);
          if (word === "outline" && c.name !== "Title") report("warning", s, `outline draws a Title's letters as outlines, so it does nothing on ${c.name}. Put it on a Title.`);
          if (word === "sign" && c.name !== "Badge") report("warning", s, `sign makes a Badge look like a hand-held sign, so it does nothing on ${c.name}. Put it on a Badge.`);
          if (word === "copy" && c.name !== "Card" && c.name !== "Title") report("warning", s, `copy puts a copy icon on a Card or a Title, so it does nothing on ${c.name}. Put it on the Card around it.`);
          if (word === "receipt" && c.name !== "Card") report("warning", s, `receipt makes a Card look like a receipt, so it does nothing on ${c.name}. Put it on a Card.`);
          if (word === "popup" && c.name !== "Sheet") report("warning", s, `popup opens a Sheet in the middle of the screen, so it does nothing on ${c.name}. Write → Sheet {popup}.`);
          if ((word === "orb" || word === "story") && c.name !== "Card") report("warning", s, `${word} is a look for a Card, so it does nothing on ${c.name}. Put it on a Card.`);
          if (word === "stay" && c.name !== "Button") report("warning", s, `stay keeps a Sheet open when a Button in it is tapped, so it does nothing on ${c.name}. Put it on a Button inside a Sheet.`);
          if (word === "backdrop" && c.name !== "Image") report("warning", s, `backdrop fills a story Card with a picture, so it does nothing on ${c.name}. Write Image(story.image) {backdrop} inside a Card {story}.`);
          if (word === "live" && c.name !== "Text") report("warning", s, `live puts a glowing dot before a line of words, so it does nothing on ${c.name}. Write Text("Today") {live}.`);
          if (word === "initials" && c.name !== "Badge") report("warning", s, `initials shows a name's first letters in a round badge, so it does nothing on ${c.name}. Write Badge(c.name) {initials}.`);
          if (word === "side" && c.name !== "Card") report("warning", s, `side puts a menu beside a Card's other parts, so it does nothing on ${c.name}. Put it on a Card: the menu first, then the page.`);
          if (word === "columns" && c.name !== "Card") report("warning", s, `columns puts a Card's parts in two columns, so it does nothing on ${c.name}. Put it on a Card.`);
          if (word === "flip" && c.name !== "Card") report("warning", s, `flip turns a Card over, so it does nothing on ${c.name}. Put it on a Card that holds two Cards: the front, then the back.`);
          if (word === "flip" && c.name === "Card" && c.args.filter((a) => a.kind === "Call" && a.name === "Card").length !== 2)
            report("warning", s, `A Card with {flip} needs two Cards inside it: the front first, then the back.`);
          return;
        }
        if (scope.has(s.path[0]!)) return value(s, scope); // a value holding a style
        const close = suggest(word, STYLE_WORDS);
        report("error", s, close
          ? `I don't know the style word "${word}". Did you mean ${close}?`
          : `I don't know the style word "${word}". Try a size (${list(SIZES)}), a color like teal, or bold.`);
        return;
      }
      case "Number": if (s.unit) report("error", s, unitMessage(s)); return;
      case "Color": amount(s.value, s.amount); return;
      case "Text": report("error", s, `Style words go without quotes. Write {${s.value}}, not {"${s.value}"}.`); return;
      case "NamedArg": {
        const either = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}` : xs.join("");
        if (s.name === "down") { // Card {board: 9, down: 14}
          if (!(s.value.kind === "Number" && Number.isInteger(s.value.value) && s.value.value >= 2 && s.value.value <= 40)) report("error", s, `down: says how many squares a board has from top to bottom, from 2 to 40, like Card {board: 9, down: 14}.`);
          else if (!c.styles?.some((x) => x.kind === "NamedArg" && x.name === "board")) report("error", s, `down: goes with board:, which says how many squares go across, like Card {board: 9, down: 14}.`);
          return;
        }
        if (s.name === "board") { // Card {board: 3}: squares, 3 across
          const n = s.value.kind === "Number" && !s.value.unit ? s.value.value : 0;
          if (c.name !== "Card") report("warning", s, `board sets a Card's parts out as squares, so it does nothing on ${c.name}. Put it on a Card.`);
          else if (!Number.isInteger(n) || n < 2 || n > 20) report("error", s.value, `board: needs how many squares go across, a whole number from 2 to 20, like Card {board: 3}.`);
          return;
        }
        if (s.name === "size" || s.name === "space" || s.name === "move") return measure(s);
        const words = MOTIONS[s.name];
        if (!words) {
          report("error", s, `I don't know "${s.name}:" inside { }.${mean(s.name, [...Object.keys(MOTIONS), "board", "size", "space", "move"])} Use ${either(["size", "space", "move", ...Object.keys(MOTIONS)].map((k) => k + ":"))}, like {size: 30} or {animate: fade}.`);
          return;
        }
        const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
        if (!words.includes(v)) {
          const close = v && suggest(v, words);
          const what = s.name === "animate" ? "the animation" : `"${s.name}:" with`;
          report("error", s.value, `I don't know ${what} "${v || "this"}".${close ? ` Did you mean ${close}?` : ""} Use ${s.name === "animate" ? list(words) : either(words)}.`);
          return;
        }
        if (s.name === "on" && !c.styles?.some((x) => x.kind === "NamedArg" && x.name === "animate"))
          report("error", s, `on: scroll says when an animation plays, so it needs one. Write {animate: fade, on: scroll}.`);
        if (s.name === "animate" && ++animations === MAX_ANIMATIONS + 1)
          report("warning", s, `This screen now has ${animations} animations. More than ${MAX_ANIMATIONS} at once can feel busy, so think about removing one.`);
      }
    }
  };

  let scene: { described: boolean } | null = null; // the Scene we're inside, if any
  const call = (c: A.Call, outer: Map<string, Decl>) => {
    const nameOnly: A.Pos = { line: c.line, col: c.col, start: c.start, end: c.start + c.name.length }; // underline just the name
    if (c.name === "Nav") {
      const top = c.args.some((a) => a.kind === "Ref" && a.path.join(".") === "top");
      for (const k of c.args) if (k.kind === "Call") {
        if (k.name !== "Button") report("warning", k, `Inside a Nav, only a Button goes on the line below, like Button("Get started") → /learn. ${k.name} belongs on a Screen.`);
        else if (!top) report("warning", k, `A Button inside a Nav sits at the end of a bar across the top, so write Nav(top, …). The bottom bar has room for links only.`);
      }
    }
    if (c.name === "Swipe") { // Swipe(left) → lane is lane - 1
      const way = c.args[0]?.kind === "Ref" ? c.args[0].path.join(".") : "";
      if (c.args.length !== 1 || !["left", "right", "up", "down"].includes(way)) report("error", nameOnly, `Swipe needs one way: left, right, up or down, like Swipe(left) → lane is lane - 1.`);
      else if (!c.action) report("error", nameOnly, `Swipe needs something to do, after →, like Swipe(${way}) → lane is lane - 1.`);
      if (c.action) action(c.action, outer);
      return;
    }
    if (c.name === "Every") { // Every("1 second") → left is left - 1
      const gap = c.args[0];
      const like = `like Every("1 second") → left is left - 1`;
      if (!gap || gap.kind === "NamedArg") report("error", nameOnly, `Every needs how often, ${like}.`);
      else if (gap.kind === "Text") {
        const m = /^\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\s*$/i.exec(gap.value);
        if (!m) report("error", gap, `"${gap.value}" isn't a wait Glide knows. Write a number and seconds, minutes or hours, ${like}.`);
        else if (/^s/i.test(m[2]!) && Number(m[1]) < 0.05) report("error", gap, `That's too fast for a phone to keep up with. The quickest is "0.05 seconds".`);
      }
      else if (gap.kind === "Number" && !gap.unit) { if (gap.value < 0.05) report("error", gap, `That's too fast for a phone to keep up with. The quickest is 0.05 seconds.`); }
      if (!c.action) report("error", nameOnly, `Every needs something to do each time, after →, ${like}.`);
      if (c.args.length > 1) report("error", c.args[1]!, `Every doesn't show anything, so nothing goes inside it. Put what it does after →, ${like}.`);
    }
    if (c.name === "Screen" || c.name === "Card") for (const a of c.args) if (a.kind === "Text" || (a.kind === "Join" && a.parts.some((x) => x.kind === "Text"))) stray(a);
    if (c.name === "Find") { report("error", nameOnly, `Find goes in a value, like Button("Open") → chosen is Find(each note in notes if note.id is openNote).`); return; }
    if (c.name === "Random") { report("error", nameOnly, `Random goes in a value, like dice is Random(1, 6) or Button("Roll") → dice is Random(1, 6).`); return; }
    if (c.name === "Add" || c.name === "Save") {
      report("error", nameOnly, `${c.name}(…) ${c.name === "Add" ? "adds a row to" : "saves a row in"} a table, so it goes after →, like Button("${c.name === "Add" ? "Send" : "Save"}") → ${c.name}("${c.args[0]?.kind === "Text" ? c.args[0].value : "notes"}", …).`);
      return;
    }
    if (c.name === "Change" || c.name === "Delete") {
      report("error", nameOnly, `${c.name}(…) ${c.name === "Change" ? "changes" : "deletes"} a row in a table, so it goes after →, like Button("${c.name === "Change" ? "Hide" : "Delete"}") → ${c.name === "Change" ? `Change("notes", note.id, done: true)` : `Delete("notes", note.id)`}.`);
      return;
    }
    if (c.name === "Notify") {
      report("error", nameOnly, `Notify(…) sends a notification when something happens, so it goes after →, like Button("Remind me") → Notify("Water", "Time for a glass").`);
      return;
    }
    if (c.name === "Ask") {
      report("error", nameOnly, `Ask(…) asks one of your Supabase functions and waits for the answer, so it goes after → and keeps the answer in a value, like Button("Fill in") → site is Ask("read-manifest", link: link).`);
      return;
    }
    if (plugged.has(c.name)) {
      report("error", nameOnly, `${c.name} is an action from a plugin, so it goes after →, like Button("Go") → ${c.name}. To show what it answers, keep it in a value first, like → answer is ${c.name}, then show answer.`);
      return;
    }
    if (!COMPONENTS.has(c.name)) {
      const close = suggest(c.name, COMPONENTS);
      report("error", nameOnly, close ? `I don't know "${c.name}". Did you mean ${close}?` : `I don't know "${c.name}". The components are ${list([...COMPONENTS])}. To make your own, write Part(${c.name}, …) with its lines under it.`);
    }
    let scope = outer;
    if (c.name === "Screen") animations = 0; // the limit is per screen
    if (c.each) {
      value(c.each.source, outer);
      scope = new Map(outer);
      declare(scope, { name: c.each.item, line: c.each.line, start: c.each.start, end: c.each.end, how: "each" });
      if (c.each.filter) condition(c.each.filter, scope);
    }
    // Otherwise: what a List(each …) shows when it has nothing to show.
    for (const a of c.args) if (a.kind === "Call" && a.name === "Otherwise" && !(c.name === "List" && c.each))
      report("error", a, `Otherwise goes inside a List(each … in …), to show when the list has nothing in it.`);
    if (c.name === "List" && c.each && c.args.filter((a) => a.kind === "Call" && a.name === "Otherwise").length > 1)
      report("warning", c.args.filter((a) => a.kind === "Call" && a.name === "Otherwise")[1]!, `A List shows one Otherwise, so this second one does nothing.`);
    // Screen(App[app]): the value that came with → /app[…] is called app on this screen.
    const passed = c.name === "Screen" && c.args[0]?.kind === "Ref" ? (c.args[0] as A.Ref).with : undefined;
    if (passed) {
      if (passed.kind === "Ref" && passed.path.length === 1 && !isName(passed.path[0]!)) {
        scope = new Map(outer);
        declare(scope, { name: passed.path[0]!, line: passed.line, start: passed.start, end: passed.end, how: "passed" });
      } else report("error", passed, `Inside [ ] goes one plain name for what this screen is given, like Screen(App[app]).`);
    }
    // Screen(Learn, title: "…", about: "…"): search engines read these before the app starts, so they're fixed words.
    if (c.name === "Screen") for (const a of c.args) if (a.kind === "NamedArg" && (a.name === "title" || a.name === "about") && a.value.kind !== "Text")
      report("error", a.value, `A Screen's ${a.name}: needs plain words in quotes, like Screen(Learn, ${a.name}: "${a.name === "title" ? "Learn to cook" : "Ten short lessons for your first meal."}").`);
    if (c.name === "Choice") {
      const opts = c.args.filter((a) => a.kind !== "NamedArg").slice(1);
      if (!(c.args[0]?.kind === "Ref" && (c.args[0] as A.Ref).path.length === 1 && !isName((c.args[0] as A.Ref).path[0]!)))
        report("error", nameOnly, `Choice needs a name for what's picked first, then the choices, like Choice(category, All, Games, Tools).`);
      else if (opts.length < 2) report("error", nameOnly, `A Choice needs at least two choices, like Choice(category, All, Games, Tools).`);
    }
    if (c.name === "Steps") {
      const names = c.args.filter((a) => a.kind !== "NamedArg").slice(1);
      if (!c.args[0] || c.args[0].kind === "NamedArg") report("error", nameOnly, `Steps needs which step you're on first, then the steps, like Steps(2, "Sign in", "Your app", Check).`);
      else if (names.length < 2) report("error", nameOnly, `Steps needs at least two steps after which one you're on, like Steps(2, "Sign in", "Your app", Check).`);
    }
    if (c.name === "Run" && (!c.args[0] || c.args[0].kind === "NamedArg"))
      report("error", nameOnly, `Run needs the Glide to run, like Run(myApp), where myApp is what someone types in Input(myApp) {code}.`);
    const worked = c.name === "Run" && c.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "worked");
    if (worked && !(worked.value.kind === "Ref" && worked.value.path.length === 1)) report("error", worked, `worked: names a value that keeps the last code that worked, like Run(myApp, worked: goodApp).`);
    if (c.name === "Meter" && !c.styles?.some((s) => s.kind === "Ref" && s.path[0] === "ring")) {
      const inside = c.args.find((a) => a.kind === "Call" && COMPONENTS.has(a.name));
      if (inside) report("error", inside, `Only a round Meter has room inside. Add {ring} to it, like Meter(left, of: 60) {ring}, or put this on its own line beside the Meter.`);
    }
    if (c.name === "Meter" && (!c.args[0] || c.args[0].kind === "NamedArg"))
      report("error", nameOnly, `Meter needs how much there is first, like Meter(balance, of: 50). Without of:, it's out of 100.`);
    if (c.name === "Light" || c.name === "Camera") {
      if (!scene) report("error", nameOnly, `${c.name} only works inside a Scene. Indent it under a Scene, next to its Models.`);
      const kind = c.args.find((a) => a.kind !== "NamedArg");
      const words = OPTIONS[c.name]!;
      if (kind && !(kind.kind === "Ref" && kind.path.length === 1 && words.includes(kind.path[0]!))) {
        const v = kind.kind === "Ref" ? kind.path.join(".") : "";
        report("error", kind, `${c.name} can be ${words.join(" or ")}.${v ? mean(v, words) : ""}`);
        for (const st of c.styles ?? []) style(c, st, outer);
        return;
      }
    }
    if (c.name === "Scene") {
      const inner = c.args.filter((a): a is A.Call => a.kind === "Call" && COMPONENTS.has(a.name));
      for (const a of c.args) if ((a.kind === "Call" && COMPONENTS.has(a.name) && !["Model", "Light", "Camera"].includes(a.name)) || a.kind === "Item") {
        const what = a.kind === "Call" ? a.name : "a row";
        report("error", a, `A Scene holds Models, a Light and a Camera. Put ${what} above or below the Scene instead.`);
      }
      if (!inner.some((a) => a.name === "Model")) report("warning", nameOnly, `This Scene has no Model yet, so there's nothing to see. Indent a Model under it, like Model("models/shoe.glb").`);
      for (const k of ["Light", "Camera"]) {
        const extra = inner.filter((a) => a.name === k)[1];
        if (extra) report("warning", extra, `A Scene uses one ${k}, so this second one does nothing.`);
      }
    }
    const allowed = NAMED[c.name] ?? [];
    let described = false;
    const outerScene = scene;
    if (c.name === "Scene") scene = { described: c.args.some((a) => a.kind === "NamedArg" && a.name === "about") };
    c.args.forEach((a, i) => {
      if (a.kind === "NamedArg") {
        if (a.name === "about") described = true;
        if (!allowed.includes(a.name) && COMPONENTS.has(c.name)) {
          const close = suggest(a.name, allowed);
          report("error", a, close
            ? `${c.name} doesn't have "${a.name}:". Did you mean ${close}:?`
            : allowed.length
              ? `${c.name} doesn't have "${a.name}:". It understands ${list(allowed.map((x) => x + ":"))}.`
              : `${c.name} doesn't take any word: settings, so "${a.name}:" does nothing.${a.name === "animate" ? ` Put it in { }, like ${c.name}{animate: fade}.` : ""}`);
          return;
        }
        if (c.name === "Data") { // where: and sort: name a column of the table, not a value
          const src = c.args[0];
          if (a.name === "first") { // first: 3 keeps just the first three rows
            if (!(src?.kind === "Text" && isTable(src.value))) report("error", a, `first: only works on a table, like Data("apps", first: 3).`);
            else if (a.value.kind !== "Number" || a.value.value < 1 || !Number.isInteger(a.value.value)) report("error", a.value, `first: takes a whole number, like first: 3.`);
            return;
          }
          if (!(src?.kind === "Text" && isTable(src.value))) report("error", a, `${a.name}: only works on a table, like Data("apps", ${a.name}: ${a.name === "sort" ? "rating" : a.name === "by" ? "key" : "featured"}).`);
          else if (a.value.kind !== "Ref" || a.value.path.length !== 1) report("error", a.value, `${a.name}: takes a column name, like ${a.name}: ${a.name === "sort" ? "rating" : a.name === "by" ? "key" : "featured"}.`);
          return;
        }
        return value(a.value, scope); // fallback: Error is a screen name, which value() lets through
      }
      if (a.kind === "Item") return item(a, scope);
      if (a.kind === "Ref" && a.path.length === 1 && OPTIONS[c.name]?.includes(a.path[0]!)) return;
      if (c.name === "Screen" && i === 0 && a.kind === "Ref") return; // Screen(Home): its name
      if (c.name === "Steps" && i > 0 && a.kind === "Ref" && a.path.length === 1) return; // Steps(1, Sent, Checked, Live): plain step names
      value(a, scope);
    });
    scene = outerScene;
    if (c.name === "Data" && c.args[0]?.kind === "Text" && isTable(c.args[0].value)) {
      const has = (k: string) => program.body.some((b) => b.kind === "Setting" && b.name === k);
      if (!has("server") && (!has("supabase") || !has("supabaseKey")))
        report("error", c.args[0], `Data("${c.args[0].value}") reads a table, so Glide needs to know where it lives. Add supabase: "https://….supabase.co" and supabaseKey: "sb_publishable_…" to app.glide, or server: "https://…" for a server of your own, or give a file like Data("data/${c.args[0].value}.json").`);
    }
    if (c.name === "Slides") {
      const cards = c.args.filter((a) => a.kind === "Call" && a.name === "Card").length;
      if (cards < 2) report("error", nameOnly, `Slides needs two or more Cards indented under it, one for each slide, like Slides(every: 5) with a Card on each line below.`);
      const every = c.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "every");
      const at = c.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "at");
      if (at && !(at.value.kind === "Ref" && at.value.path.length === 1)) report("error", at, `at: names a value that keeps which slide is showing, like Slides(every: 5, at: page). Then Steps(page, …) can follow along.`);
      if (every && every.value.kind === "Number" && every.value.value < 3) report("warning", every, `Slides that change every ${every.value.value} seconds are hard to read. Try every: 5 or more.`);
    }
    if (c.name === "Link") {
      const words = c.args.find((a) => a.kind !== "NamedArg"); // words, or parts indented under it
      const to = c.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "to");
      if (!words || !to) report("error", nameOnly, `Link needs its words (or parts indented under it) and where it goes, like Link("GitHub", to: "https://github.com/you") or Link("Learn", to: "/first").`);
      else if (to.value.kind === "Text" && !/^(https?:\/\/|mailto:|tel:|sms:|\/)/.test(to.value.value))
        report("warning", to.value, `"${to.value.value}" isn't a web address. Start it with https://, like "https://${to.value.value.replace(/^\/+/, "")}".`);
    }
    if (c.name === "Model") {
      const src = c.args.find((a) => a.kind !== "NamedArg");
      if (!src) report("error", nameOnly, `Model needs a 3D file, like Model("models/shoe.glb", about: "A red running shoe").`);
      else if (src.kind === "Text" && !/\.(glb|gltf)(\?.*)?$/i.test(src.value))
        report("error", src, `Model shows 3D files ending in .glb or .gltf, and "${src.value}" isn't one. Most 3D apps can save as .glb.`);
      if (!described && !scene?.described) report("warning", nameOnly, scene
        ? `This Model has no description for people who can't see it. Add about: "…" to it, or describe the whole Scene, like Scene(about: "Earth and its Moon").`
        : `This Model has no description for people who can't see it. Add about: "…", like Model("models/shoe.glb", about: "A red running shoe").`);
    }
    if (c.name === "Video") {
      const src = c.args.find((a) => a.kind !== "NamedArg");
      if (!src) report("error", nameOnly, `Video needs a video file, like Video("intro.mp4", about: "A quick look at the app").`);
      else if (src.kind === "Text" && !/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(src.value))
        report("error", src, `Video plays files ending in .mp4, .webm or .mov, and "${src.value}" isn't one.`);
      if (!described) report("warning", nameOnly, `This Video has no description for people who can't see it. Add about: "…", like Video("intro.mp4", about: "A quick look at the app").`);
    }
    if (c.name === "Upload") { // Upload(logo, to: "listings"): pick a file, send it to Supabase Storage, keep its web address
      const what = c.args[0], to = c.args.find((a): a is A.NamedArg => a.kind === "NamedArg" && a.name === "to");
      if (!(what?.kind === "Ref" && what.path.length === 1 && !isName(what.path[0]!) && !OPTIONS.Upload!.includes(what.path[0]!)))
        report("error", nameOnly, `Upload needs a name for the file first, then where it goes, like Upload(logo, to: "pictures").`);
      if (!to) report("error", nameOnly, `Upload needs to know which Supabase Storage bucket the files go in, like Upload(logo, to: "pictures").`);
      else if (!(to.value.kind === "Text" && /^[a-z0-9][a-z0-9._-]*$/.test(to.value.value)))
        report("error", to.value, `to: takes a bucket's name in quotes, in small letters, like to: "pictures".`);
      else if (program.body.some((b) => b.kind === "Setting" && b.name === "server")) report("error", nameOnly, `Upload works with Supabase for now, not with server:. Leave it out, or keep this app's data in Supabase.`);
      else needsSupabase(to.value, `Upload sends files to Supabase Storage`);
    }
    if (c.name === "Image" && !described)
      report("warning", nameOnly, `This Image has no description for people who can't see it. Add about: "…", like Image(app.cover, about: "The app's cover").`);
    for (const s of c.styles ?? []) style(c, s, scope);
    if (c.action) action(c.action, scope);
    if (c.condition) condition(c.condition, scope);
    if (c.condition && c.name === "Screen") report("error", c.condition, `A Screen can't have an if, so its parts would show every time. Put the if at the end of the line it's for, like Text("Hi") if signedIn.`);
  };

  const needsSupabase = (at: A.Pos, what: string) => {
    const has = (k: string) => program.body.some((b) => b.kind === "Setting" && b.name === k);
    if (!has("server") && (!has("supabase") || !has("supabaseKey")))
      report("error", at, `${what}, so Glide needs to know where it lives. Add supabase: "https://….supabase.co" and supabaseKey: "sb_publishable_…" to app.glide, or server: "https://…" for a server of your own.`);
  };
  // Add(notes, text: note), Change(notes, note.id, done: true), Delete(notes, note.id): no quotes, so notes is a list in a value.
  /** What goes in a row: a value, or one Random picks. */
  const column = (v: A.Expr, scope: Map<string, Decl>): unknown => v.kind === "Call" && v.name === "Random" ? pick(v, scope) : value(v, scope);
  const inEach = (a: A.Call, scope: Map<string, Decl>): unknown => {
    const e = a.each!, like = a.name === "Change" ? `Change(each ${e.item} in ${e.source.path[0]}, done: true)` : `Delete(each ${e.item} in ${e.source.path[0]} if ${e.item}.done)`;
    if (e.source.path.length > 1 || scope.get(e.source.path[0]!)?.how !== "state") return report("error", e, `${a.name} works on a list you set up at the top, like remember ${e.source.path[0]} is empty.`);
    value(e.source, scope);
    const inner = new Map(scope);
    declare(inner, { name: e.item, line: e.line, start: e.start, end: e.end, how: "each" });
    if (e.filter) condition(e.filter, inner);
    const cols = a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg");
    if (a.name === "Change" && !cols.length) return report("error", a, `Change needs what to change on each one, like ${like}.`);
    if (a.name === "Delete" && a.args.length) return report("error", a.args[0]!, `Delete needs only which ones, like ${like}.`);
    for (const c of cols) column(c.value, inner);
  };
  const inList = (a: A.Call, scope: Map<string, Decl>): unknown => {
    const list = a.args[0] as A.Ref, name = list.path[0]!, d = scope.get(name);
    const like = a.name === "Add" ? `Add(${name}, text: note)` : a.name === "Change" ? `Change(${name}, note.id, done: true)` : `Delete(${name}, note.id)`;
    if (list.path.length > 1 || (d && d.how !== "state")) return report("error", list, `${a.name} works on a list you set up at the top, like remember notes is empty.`);
    if (!d) {
      const close = suggest(name, [...scope.keys()]);
      return report("error", list, `I don't know the list "${name}".${close ? ` Did you mean ${close}?` : ` Set it up at the top, like remember ${name} is empty. For a table, put its name in quotes, like ${a.name}("${name}", …).`}`);
    }
    value(list, scope);
    const from = program.body.find((s): s is A.State => s.kind === "State" && s.name === name)?.value;
    if (from?.kind === "Call" && from.name === "Data") return report("error", list, `${name} comes from Data, so it can't be changed here. For a table, put its name in quotes, like ${a.name}("${name}", …).`);
    if (from && !(from.kind === "Ref" && from.path[0] === "empty")) return report("error", list, `${name} isn't a list. Start it as one, like remember ${name} is empty.`);
    const others = a.args.slice(1).filter((x) => x.kind !== "NamedArg") as A.Expr[], cols = a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg");
    const first = a.name === "Add" && others.length === 1 && others[0]!.kind === "Ref" && (others[0] as A.Ref).path.join(".") === "first";
    if (a.name === "Add" && others.length && !first) return report("error", others[0]!, `Give each thing in the row a name, like ${like}. To put it at the top of the list, add first: Add(${name}, first, text: note).`);
    if (a.name === "Add" && !cols.length) return report("error", a, `Add needs what to keep, like ${like}.`);
    if (a.name === "Change" && (others.length !== 1 || !cols.length)) return report("error", a, `Change needs which row and what to change, like ${like}.`);
    if (a.name === "Delete" && others.length + (cols.length ? 1 : 0) !== 1) return report("error", a, `Delete needs which row, like ${like}, or which ones, like Delete(${name}, done: true).`);
    if (!first) others.forEach((x) => value(x, scope));
    cols.forEach((x) => { if (x.name === "id") report("error", x, `Glide gives each row its own id, so call this something else.`); column(x.value, scope); });
  };
  // → Add("submissions", name: appName, link: link): a new row, each column: its value.
  const addRow = (a: A.Call, scope: Map<string, Decl>) => {
    const nameOnly: A.Pos = { line: a.line, col: a.col, start: a.start, end: a.start + a.name.length };
    const table = a.args[0];
    if (!(table?.kind === "Text" && isTable(table.value))) {
      report("error", table ?? nameOnly, `${a.name} needs the table's name first, then each column: value, like ${a.name}("notes", text: note).`);
      return;
    }
    const cols = a.args.slice(1);
    if (!cols.length) report("error", nameOnly, `${a.name} needs at least one column: value after the table, like ${a.name}("${table.value}", name: name).`);
    for (const c of cols) {
      if (c.kind !== "NamedArg") { report("error", c, `Each part of ${a.name} is a column: value, like name: appName.`); continue; }
      if (!isTable(c.name)) report("error", c, `"${c.name}" can't be a column name. Use letters, numbers and _.`);
      value(c.value, scope);
    }
    needsSupabase(table, `${a.name}("${table.value}") ${a.name === "Add" ? "adds to" : "saves in"} a table`);
  };
  // → Change("notes", note.id, done: true) / → Delete("notes", note.id): the row whose id is that value.
  const editRow = (a: A.Call, scope: Map<string, Decl>) => {
    const nameOnly: A.Pos = { line: a.line, col: a.col, start: a.start, end: a.start + a.name.length };
    const like = a.name === "Change" ? `Change("notes", note.id, done: true)` : `Delete("notes", note.id)`;
    const table = a.args[0];
    if (!(table?.kind === "Text" && isTable(table.value))) {
      report("error", table ?? nameOnly, `${a.name} needs the table's name first, then which row (its id), like ${like}.`);
      return;
    }
    const which = a.args[1];
    if (!which || which.kind === "NamedArg") {
      report("error", which ?? nameOnly, `${a.name} needs to know which row, so put its id after the table's name, like ${like}.`);
      return;
    }
    value(which, scope);
    const cols = a.args.slice(2);
    if (a.name === "Change" && !cols.length) report("error", nameOnly, `Change needs at least one column: value to change, like Change("${table.value}", …, done: true).`);
    if (a.name === "Delete" && cols.length) report("error", cols[0]!, `Delete removes the whole row, so it needs only the table and the row's id, like Delete("${table.value}", …).`);
    else for (const c of cols) {
      if (c.kind !== "NamedArg") { report("error", c, `Each part after the row's id is a column: value, like done: true.`); continue; }
      if (!isTable(c.name)) report("error", c, `"${c.name}" can't be a column name. Use letters, numbers and _.`);
      value(c.value, scope);
    }
    needsSupabase(table, `${a.name}("${table.value}") ${a.name === "Change" ? "changes" : "deletes"} a row in a table`);
  };
  // → site is Ask("read-manifest", link: link): one of the app's Supabase functions, by name, with each name: value.
  const askFn = (a: A.Call, scope: Map<string, Decl>) => {
    const nameOnly: A.Pos = { line: a.line, col: a.col, start: a.start, end: a.start + a.name.length };
    const fn = a.args[0];
    if (!(fn?.kind === "Text" && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(fn.value))) {
      report("error", fn ?? nameOnly, `Ask needs your function's name first, then each name: value it needs, like Ask("read-manifest", link: link).`);
      return;
    }
    for (const x of a.args.slice(1)) {
      if (x.kind !== "NamedArg") { report("error", x, `Each part after the function's name is a name: value, like link: link.`); continue; }
      value(x.value, scope);
    }
    needsSupabase(fn, `Ask("${fn.value}") asks a function on a server`);
  };
  const action = (a: A.Action, scope: Map<string, Decl>): void => {
    switch (a.kind) {
      case "Route": if (a.with) value(a.with, scope); return;
      case "Back": return;
      case "Set": {
        const head = a.target[0]!;
        const d = scope.get(head);
        if (d) {
          uses.push({ name: head, start: a.start, end: a.start + head.length, decl: d });
          if (d.how === "rule") report("error", a, `${head} works itself out from line ${d.line}, so it can't be changed here. Change one of the values it looks at instead.`);
        } else {
          const close = suggest(head, scope.keys());
          report("error", a, close
            ? `I can't change "${head}" because it was never set up. Did you mean ${close}?`
            : `I can't change "${head}" because it was never set up. Add ${head} is 0 near the top.`);
        }
        if (a.value.kind === "Call" && a.value.name === "Ask") return askFn(a.value, scope);
        // → code is ScanQR, → place is Location("Lagos"): a plugin's answer
        const from = a.value.kind === "Call" ? a.value.name : a.value.kind === "Ref" && a.value.path.length === 1 && !scope.has(a.value.path[0]!) ? a.value.path[0]! : "";
        if (plugged.has(from)) {
          if (a.value.kind === "Call") {
            for (const x of a.value.args) value((x.kind === "NamedArg" ? x.value : x) as A.Expr, scope);
            if (a.value.styles) report("warning", a.value.styles[0]!, `{ } does nothing on an action. Put it on the part that's tapped.`);
          }
          return;
        }
        // A capital word on its own is a label (tab is Work); with ( ) it can only be a plugin
        if (a.value.kind === "Call" && /^[A-Z][A-Za-z0-9]*$/.test(from) && !COMPONENTS.has(from) && !["Random", "Find", "Data"].includes(from)) {
          const close = suggest(from, plugged);
          report("error", a.value, close ? `I don't know "${from}". Did you mean ${close}?`
            : `I don't know "${from}". If it comes from a plugin, add the plugin first: glide add ${from.toLowerCase()}. If it's words, put them in quotes.`);
          return;
        }
        if (a.value.kind === "Call" && a.value.name === "Random") { pick(a.value, scope); return; }
        return value(a.value, scope);
      }
      case "Do":
        if (ACCOUNT.includes(a.name)) {
          if (a.name === "signOut" && a.with) report("warning", a.with, `signOut doesn't need anything in [ ]. Write → signOut.`);
          if (a.name !== "signOut" && !a.with) report("error", a, a.name === "sendCode" ? `sendCode needs the email to send to, like → sendCode[email].` : `signIn needs the code they typed, like → signIn[code].`);
          needsSupabase(a, `${a.name} signs people in`);
        } else if (DOINGS.includes(a.name)) { if (!a.with) report("error", a, `${a.name} needs to know what, like → ${a.name}[app].`); }
        else {
          const close = suggest(a.name, ["back", ...DOINGS, ...ACCOUNT]);
          report("warning", a, close
            ? `I don't know the action "${a.name}". Did you mean ${close}?`
            : `I don't know the action "${a.name}" yet. → can go to a screen (/apps), go back, change a value (count is count + 1), or show a Toast or Sheet.`);
        }
        if (a.with) value(a.with, scope);
        return;
      case "Call":
        if (plugged.has(a.name)) { // → Confetti, → Share("Look", link): an Action from a plugin
          for (const x of a.args) value((x.kind === "NamedArg" ? x.value : x) as A.Expr, scope);
          if (a.styles) report("warning", a.styles[0]!, `{ } does nothing on an action. Put it on the part that's tapped.`);
          return;
        }
        if (a.name === "Notify") { // → Notify("Title", "words"): a notification on the phone
          const said = a.args.filter((x) => x.kind !== "NamedArg");
          if (!said.length) report("error", a, `Notify needs at least a title, like → Notify("Water", "Time for a glass").`);
          for (const x of said) value(x as A.Expr, scope);
          const named = a.args.filter((x): x is A.NamedArg => x.kind === "NamedArg");
          for (const n of named) {
            if (n.name !== "in" && n.name !== "at") { report("error", n, `Notify doesn't take "${n.name}:". It takes in: for a wait, like in: "30 minutes", or at: for a time, like at: "9:00".`); continue; }
            value(n.value, scope);
            const v = n.value.kind === "Text" ? n.value.value : undefined;
            if (v === undefined) continue;
            if (n.name === "in" && !/^\s*\d+(?:\.\d+)?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)\s*$/i.test(v))
              report("error", n.value, `"${v}" isn't a wait Glide knows. Write a number and seconds, minutes, hours, days or weeks, like in: "30 minutes".`);
            if (n.name === "at") {
              const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/i.exec(v);
              if (!m || Number(m[2] ?? 0) > 59 || Number(m[1]) > (m[3] ? 12 : 23) || (m[3] && Number(m[1]) === 0))
                report("error", n.value, `"${v}" isn't a time Glide knows. Write it like a clock, like at: "9:00", "21:30" or "9pm".`);
            }
          }
          if (named.filter((n) => n.name === "in" || n.name === "at").length > 1) report("error", named[1]!, `Notify takes in: or at:, not both. Pick one: a wait, or a time.`);
          return;
        }
        if (["Change", "Delete"].includes(a.name) && a.each) { inEach(a, scope); return; }
        if (["Add", "Change", "Delete"].includes(a.name) && a.args[0]?.kind === "Ref") { inList(a, scope); return; }
        return a.name === "Add" || a.name === "Save" ? addRow(a, scope) : a.name === "Change" || a.name === "Delete" ? editRow(a, scope) : call(a, scope);
      case "Chain": a.steps.forEach((s) => action(s, scope)); if (a.catch) action(a.catch, scope); return;
    }
  };

  const condition = (c: A.Condition, scope: Map<string, Decl>): void => {
    switch (c.kind) {
      case "Is": case "Has": value(c.left, scope); value(c.right, scope); return;
      case "Not": return condition(c.value, scope);
      case "And": case "Or": condition(c.left, scope); condition(c.right, scope); return;
      case "Truthy": return value(c.value, scope);
      case "Any": {
        value(c.source, scope);
        const inner = new Map(scope);
        declare(inner, { name: c.item, line: c.line, start: c.start, end: c.end, how: "each" });
        return condition(c.where, inner);
      }
    }
  };

  for (const a of program.actions ?? []) for (const n of a.needs ?? [])
    if (!program.body.some((b) => b.kind === "Setting" && b.name === n)) report("error", { line: a.line, col: 1, start: 0, end: 0 }, `The ${a.name} plugin needs ${n}:. Add it to app.glide, like ${n}: "…". The plugin's own notes say what to put.`);
  for (const s of program.body) {
    switch (s.kind) {
      case "Setting": {
        const from = program.actions?.find((a) => a.needs?.includes(s.name));
        if (from && !SETTINGS.includes(s.name)) {
          if (s.value.kind !== "Text") report("error", s.value, `${s.name}: needs text in quotes, like ${s.name}: "…". The ${from.name} plugin uses it.`);
          else if (SECRET.test(s.value.value.trim())) report("error", s.value, `This looks like a secret key. Never put one in an app: anyone who opens the app could read it. Ask the service for a public or publishable key instead.`);
        } else if (!SETTINGS.includes(s.name)) {
          const close = suggest(s.name, SETTINGS);
          report("error", s, `I don't know the setting "${s.name}:".${close ? ` Did you mean ${close}:?` : ""} App settings are ${list(SETTINGS.map((x) => x + ":"))}.`);
        } else if (s.name === "theme") {
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          if (!THEMES.includes(v)) report("error", s.value, `theme: can be dark, light or auto.${v ? mean(v, THEMES) : ""}`);
        } else if (s.name === "layout") {
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          if (!LAYOUTS.includes(v)) report("error", s.value, `layout: can be app (a phone app, the usual), narrow (the same, but it stays about as wide as a phone on a big window) or site (a website: a bar across the top with your app's name, wider pages, bigger headlines).${v ? mean(v, LAYOUTS) : ""}`);
        } else if (s.name === "color") {
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          if (s.value.kind !== "Color" && !COLORS.includes(v)) report("error", s.value, `color: is your app's own color, for its buttons and highlights. Use a name, like color: blue, or a hex, like color: #7C5CFF.${v ? mean(v, COLORS) : ""}`);
        } else if (s.name === "glow") {
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          if (!GLOWS.includes(v)) report("error", s.value, `glow: can be bright (teal and purple glows behind every page, the usual), soft (one faint teal glow at the top) or none (the plain background).${v ? mean(v, GLOWS) : ""}`);
        } else if (s.name === "motion") {
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          if (!MOTION_LEVELS.includes(v)) report("error", s.value, `motion: can be calm (things move only when touched, the usual) or lively (glows drift, story icons float, cards glide in as you scroll, and a light sweeps across cards and buttons under the mouse).${v ? mean(v, MOTION_LEVELS) : ""}`);
        } else if (s.name === "install") {
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          if (!INSTALLS.includes(v)) report("error", s.value, `install: can be auto (offer to install the app) or off.${v ? mean(v, INSTALLS) : ""}`);
        } else if (s.name === "address") {
          if (s.value.kind !== "Text" || !/^https:\/\/[^\s/?#@]+\/?$/.test(s.value.value))
            report("error", s.value, `address: needs where your finished app lives, in quotes, like address: "https://example.com". Start it with https:// and leave out anything after the name.`);
        } else if (s.name === "supabase") {
          if (s.value.kind !== "Text" || !/^https:\/\/\S+$/.test(s.value.value))
            report("error", s.value, `supabase: needs your project's address in quotes, like supabase: "https://abcd.supabase.co". It's under Project Settings → Data API.`);
          else if (program.body.some((b) => b.kind === "Setting" && b.name === "server")) report("error", s, `An app keeps its data in one place. Use supabase: or server:, not both.`);
        } else if (s.name === "server") {
          if (s.value.kind !== "Text" || !/^(https:\/\/[^\s/?#@]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)(\/[^\s?#@]*)?$/.test(s.value.value))
            report("error", s.value, `server: needs your server's address in quotes, starting with https://, like server: "https://api.example.com". While you're building, server: "http://localhost:3000" works too.`);
          else if (s.value.value.startsWith("http:")) report("warning", s.value, `This server is on your own computer, so only you can use the app. Put its https:// address here before you share it.`);
        } else if (s.name === "supabaseKey") {
          const v = s.value.kind === "Text" ? s.value.value : "";
          if (!v) report("error", s.value, `supabaseKey: needs your publishable key in quotes, like supabaseKey: "sb_publishable_…". It's under Project Settings → API Keys.`);
          else if (/^sb_secret_/.test(v) || /c2VydmljZV9yb2xl|service_role/.test(v))
            report("error", s.value, `This is a secret key. Never put it in an app: anyone who opens the app could read it and change everything. Use the publishable key (sb_publishable_…) instead.`);
        } else if (s.name === "welcome") {
          // welcome: Welcome — that screen opens the first time someone opens the app, never again after they leave it.
          const v = s.value.kind === "Ref" ? s.value.path.join(".") : "";
          const names = program.body.flatMap((b) => b.kind === "Call" && b.name === "Screen" && b.args[0]?.kind === "Ref" ? [b.args[0].path.join(".")] : []);
          if (!v) report("error", s.value, `welcome: names the screen to show the first time, like welcome: Welcome.`);
          else if (!names.includes(v)) report("error", s.value, `welcome: ${v} needs a Screen(${v}) to show.${mean(v, names)}`);
        } else if (s.value.kind !== "Text") report("error", s.value, `${s.name}: needs text in quotes, like ${s.name}: "${s.name === "font" || s.name === "headings" ? "fonts/MyBrand.woff2" : "Pulse Notes"}".`);
        else if (s.name === "icon" && !/\.png(\?.*)?$/i.test(s.value.value))
          report("error", s.value, `icon: needs a square picture ending in .png, like icon: "images/logo.png". 512 by 512 works on every phone.`);
        else if ((s.name === "font" || s.name === "headings") && !/\.(woff2?|ttf|otf)(\?.*)?$/i.test(s.value.value))
          report("error", s.value, `${s.name}: needs a font file ending in .woff2, .woff, .ttf or .otf, like ${s.name}: "fonts/MyBrand.woff2".`);
        break;
      }
      case "State":
        if (s.kept && s.value.kind === "Call" && s.value.name === "Data") report("error", s, `${s.name} comes from the internet each time, so there's nothing to remember. Leave remember out.`);
        else if (s.value.kind === "Call" && s.value.name === "Random") pick(s.value, global);
        else value(s.value, global);
        break;
      case "Rule": condition(s.when, global); break;
      case "Call": call(s, global); break;
      case "Item": item(s, global); break;
      default: stray(s as A.Expr);
    }
  }

  problems.sort((a, b) => a.start - b.start);
  return { problems, uses, decls };
}
