// "What Flash sees": the syntax tree drawn as cards on branches.
// Components are cards; their values are colored chips inside; what they look like,
// do and when they show are short labeled rows; child components hang on tree lines.

import type * as A from "@glide-dev/flash";

const SIZES = new Set(["small", "normal", "large", "huge", "giant"]);
const COLORS = new Set(["teal", "amber", "red", "blue", "purple", "coral", "green", "pink", "gray", "white", "black"]);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const at = (n: A.Pos) => `data-s="${n.start}" data-e="${n.end}"`;

// ── Values as chips ──────────────────────────────────────────
function chip(e: A.Expr): string {
  switch (e.kind) {
    case "Text": return `<span class="c c-str" ${at(e)}>"${esc(e.value)}"</span>`;
    case "Number": return `<span class="c c-num" ${at(e)}>${esc(e.raw)}</span>`;
    case "Color": return `<span class="c c-num" ${at(e)}><i class="sw" style="background:${e.value}"></i>${e.value}</span>`;
    case "Ref": return `<span class="c c-ref" ${at(e)}>${esc(e.path.join("."))}${e.with ? `<b class="k">[</b>${chip(e.with)}<b class="k">]</b>` : ""}</span>`;
    case "Join": return `<span class="c-group" ${at(e)}>${e.parts.map(chip).join("")}</span>`;
    case "Fallback": return `<span class="c-group" ${at(e)}>${chip(e.value)}<b class="k" title="or, if missing">|</b>${chip(e.fallback)}</span>`;
    case "Math": return `<span class="c-group" ${at(e)}>${chip(e.left)}<b class="k">${e.op}</b>${chip(e.right)}</span>`;
    case "Negate": return `<span class="c-group"><b class="k">-</b>${chip(e.value)}</span>`;
    case "Call": return `<span class="c c-comp" ${at(e)}>${esc(e.name)}<b class="k">(</b>${e.args.map((a) => a.kind === "NamedArg" ? named(a) : a.kind === "Item" ? chip(a.value) : chip(a)).join("")}<b class="k">)</b></span>`;
  }
}
const named = (a: A.NamedArg) => `<span class="c-group" ${at(a)}><span class="c-key">${esc(a.name)}:</span>${chip(a.value)}</span>`;

function style(s: A.Style): string {
  if (s.kind === "Ref" && s.path.length === 1) {
    const w = s.path[0]!;
    if (COLORS.has(w)) return `<span class="c c-num" ${at(s)}><i class="sw" style="background:var(--g-${w})"></i>${w}</span>`;
    return `<span class="c ${SIZES.has(w) ? "c-num" : "c-word"}" ${at(s)}>${w}</span>`;
  }
  if (s.kind === "NamedArg") return named(s);
  return chip(s);
}

// ── Actions and conditions as short sentences ───────────────
function action(a: A.Action): string {
  switch (a.kind) {
    case "Route": return `<span class="c c-route" ${at(a)}>go to ${esc(a.path)}</span>${a.with ? `<span class="w">with</span>${chip(a.with)}` : ""}`;
    case "Back": return `<span class="c c-route" ${at(a)}>go back</span>`;
    case "Set": return `<span class="c c-ref" ${at(a)}>${esc(a.target.join("."))}</span><span class="w">becomes</span>${chip(a.value)}`;
    case "Do": return `<span class="c c-route" ${at(a)}>${esc(a.name)}</span>${a.with ? `<span class="w">with</span>${chip(a.with)}` : ""}`;
    case "Call": return chip(a);
    case "Chain": return a.steps.map((s, i) => (i ? `<span class="w k">then</span>` : "") + action(s)).join("")
      + (a.catch ? `<span class="w k">if it fails</span>${action(a.catch)}` : "");
  }
}

function cond(c: A.Condition): string {
  switch (c.kind) {
    case "Truthy": return chip(c.value);
    case "Not": return `<b class="k">not</b>${cond(c.value)}`;
    case "And": return `${cond(c.left)}<b class="k">and</b>${cond(c.right)}`;
    case "Or": return `${cond(c.left)}<b class="k">or</b>${cond(c.right)}`;
    case "Is": return `${chip(c.left)}<b class="k">${c.negated ? "is not" : "is"}</b>${chip(c.right)}`;
  }
}

const row = (label: string, body: string, cls = "") => `<div class="row ${cls}"><span class="rl">${label}</span><span class="rb">${body}</span></div>`;

// ── Cards ────────────────────────────────────────────────────
interface Ctx { collapsed: Set<string> }

function card(n: A.Call | A.Item, path: string, ctx: Ctx, extraKids: A.Statement[] = []): string {
  const isCall = n.kind === "Call";
  const rows: string[] = [];
  const kids: string[] = [];
  let title: string;
  if (isCall) {
    title = `<span class="name">${esc(n.name)}</span>`;
    if (n.each) rows.push(row("each", `${`<span class="c c-ref" ${at(n.each)}>${esc(n.each.item)}</span>`}<span class="w">in</span>${chip(n.each.source)}`, "r-each"));
    const values: string[] = [];
    n.args.forEach((a, i) => {
      if (a.kind === "Call" || a.kind === "Item") kids.push(card(a, `${path}.${i}`, ctx));
      else values.push(a.kind === "NamedArg" ? named(a) : chip(a));
    });
    if (values.length) rows.unshift(row("has", values.join("")));
    if (n.styles?.length) rows.push(row("looks", n.styles.map(style).join(""), "r-look"));
  } else {
    title = chip(n.value);
  }
  if (n.action) rows.push(row("does", `<b class="k">→</b>${action(n.action)}`, "r-do"));
  if (n.condition) rows.push(row("only if", cond(n.condition), "r-if"));
  extraKids.forEach((k, i) => kids.push(statement(k, `${path}.s${i}`, ctx)));

  const open = !ctx.collapsed.has(path);
  const fold = kids.length
    ? `<button class="fold" data-fold="${path}" aria-expanded="${open}" title="${open ? "Fold" : "Unfold"}">${open ? "▾" : "▸"}<small>${open ? "" : kids.length}</small></button>`
    : `<span class="fold-gap"></span>`;
  return `<div class="node${isCall ? "" : " item"}">
    <div class="card" ${at(n)}>
      <div class="head">${fold}${title}<span class="ln">line ${n.line}</span></div>
      ${rows.join("")}
    </div>
    ${kids.length && open ? `<div class="kids">${kids.join("")}</div>` : ""}
  </div>`;
}

function statement(s: A.Statement, path: string, ctx: Ctx): string {
  if (s.kind === "State" || s.kind === "Setting") {
    return `<div class="node value"><div class="card" ${at(s)}><div class="head"><span class="fold-gap"></span>
      <span class="${s.kind === "State" ? "c c-ref" : "c-key"}">${esc(s.name)}${s.kind === "Setting" ? ":" : ""}</span>
      ${s.kind === "State" ? `<b class="k">is</b>` : ""}${chip(s.value)}<span class="ln">line ${s.line}</span></div></div></div>`;
  }
  return card(s, path, ctx);
}

/** The whole file. Values and settings first, then the Screen with everything after it inside. */
export function renderTree(p: A.Program, collapsed: Set<string>): string {
  const ctx: Ctx = { collapsed };
  const values = p.body.filter((s) => s.kind === "State" || s.kind === "Setting");
  const rest = p.body.filter((s) => s.kind !== "State" && s.kind !== "Setting");
  const screenAt = rest.findIndex((s) => s.kind === "Call" && s.name === "Screen");
  const parts: string[] = [];
  if (values.length) parts.push(`<div class="group"><p class="glabel">Values</p>${values.map((s, i) => statement(s, `v${i}`, ctx)).join("")}</div>`);
  if (screenAt >= 0) {
    const before = rest.slice(0, screenAt);
    before.forEach((s, i) => parts.push(statement(s, `b${i}`, ctx)));
    parts.push(`<div class="group"><p class="glabel">Screen</p>${card(rest[screenAt] as A.Call, "screen", ctx, rest.slice(screenAt + 1))}</div>`);
  } else if (rest.length) {
    parts.push(`<div class="group"><p class="glabel">Parts</p>${rest.map((s, i) => statement(s, `p${i}`, ctx)).join("")}</div>`);
  }
  return parts.join("") || `<p class="empty">Nothing yet. Type some Glide on the left.</p>`;
}
