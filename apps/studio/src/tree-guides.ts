// Tree lines in the editor: ├─ │ └─ drawn in the indentation, so Glide code looks like the tree it is.
// They are drawn on top of the text, never typed into it, so copying code gives plain spaces.

import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
import { lex, type Token } from "@glide-dev/flash";
import { foldService, foldGutter, codeFolding, foldKeymap } from "@codemirror/language";
import { keymap } from "@codemirror/view";

/** One stroke on a line: a straight │, a ├─ branch, or a └─ last branch. `x` and `to` are in characters. */
export interface Guide { kind: "pipe" | "tee" | "end"; x: number; to: number; depth: number }

interface TreeNode { line: number; indent: number; parent: number; last: boolean; hasKids: boolean; depth: number }

const OPENERS = new Set(["(", "{", "["]);
const CLOSERS = new Set([")", "}", "]"]);

/** Lines that continue the line above (→ …, if …, then: …) are not new branches. */
function continues(t: Token, next: Token | undefined) {
  if (t.type === "symbol") return true; // → { ) , | :
  if (t.type === "op" || (t.type === "keyword" && t.value !== "not")) return true;
  return t.type === "word" && (t.value === "then" || t.value === "catch") && next?.value === ":";
}

/** Work out the tree lines for every line of the file. */
export function treeGuides(tokens: Token[], lineCount: number): Map<number, Guide[]> {
  const nodes: TreeNode[] = [];
  const stack: number[] = [];
  let depth = 0; // bracket depth: inside ( ) spacing doesn't make a tree
  tokens.forEach((t, i) => {
    if (t.newline && depth === 0 && !continues(t, tokens[i + 1])) {
      const indent = t.indent ?? 0;
      while (stack.length && nodes[stack[stack.length - 1]!]!.indent >= indent) stack.pop();
      const parent = stack.length ? stack[stack.length - 1]! : -1;
      nodes.push({ line: t.line, indent, parent, last: true, hasKids: false, depth: parent >= 0 ? nodes[parent]!.depth + 1 : 0 });
      stack.push(nodes.length - 1);
    }
    if (t.type === "symbol" && OPENERS.has(t.value)) depth++;
    if (t.type === "symbol" && CLOSERS.has(t.value)) depth = Math.max(0, depth - 1);
  });
  // a node is "last" when no later node shares its parent
  const lastChild = new Map<number, number>();
  nodes.forEach((n, i) => { lastChild.set(n.parent, i); if (n.parent >= 0) nodes[n.parent]!.hasKids = true; });
  nodes.forEach((n, i) => (n.last = lastChild.get(n.parent) === i));

  const out = new Map<number, Guide[]>();
  let k = -1; // the node that owns the current line
  for (let line = 1; line <= lineCount; line++) {
    while (k + 1 < nodes.length && nodes[k + 1]!.line <= line) k++;
    if (k < 0) continue;
    const m = nodes[k]!;
    const g: Guide[] = [];
    const climb = (c: TreeNode) => {
      // a │ for every ancestor that still has siblings coming further down
      for (let n = c; n.parent >= 0; n = nodes[n.parent]!) {
        const p = nodes[n.parent]!;
        if (!n.last) g.push({ kind: "pipe", x: p.indent, to: p.indent, depth: p.depth });
      }
    };
    if (m.line === line) {
      if (m.parent >= 0) {
        const p = nodes[m.parent]!;
        g.push({ kind: m.last ? "end" : "tee", x: p.indent, to: m.indent, depth: p.depth });
        climb(p);
      }
    } else {
      if (m.hasKids) g.push({ kind: "pipe", x: m.indent, to: m.indent, depth: m.depth });
      climb(m);
    }
    if (g.length) out.set(line, g);
  }
  return out;
}

class GuideWidget extends WidgetType {
  constructor(readonly guides: Guide[], readonly key: string) { super(); }
  eq(other: GuideWidget) { return other.key === this.key; }
  toDOM() {
    const host = document.createElement("span");
    host.className = "cm-tree";
    host.setAttribute("aria-hidden", "true");
    for (const g of this.guides) {
      const color = `var(--syn-b${g.depth % 3})`;
      const v = document.createElement("span");
      v.className = `cm-tree-${g.kind}`;
      v.style.setProperty("--x", String(g.x));
      v.style.setProperty("--w", String(Math.max(0.6, g.to - g.x - 0.8)));
      v.style.setProperty("--c", color);
      host.appendChild(v);
      if (g.kind === "tee") {
        const h = document.createElement("span");
        h.className = "cm-tree-arm";
        h.style.cssText = v.style.cssText;
        host.appendChild(h);
      }
    }
    return host;
  }
  ignoreEvent() { return false; }
}

function build(view: EditorView): DecorationSet {
  const doc = view.state.doc;
  const guides = treeGuides(lex(doc.toString()).tokens, doc.lines);
  const b = new RangeSetBuilder<Decoration>();
  for (let n = 1; n <= doc.lines; n++) {
    const g = guides.get(n);
    if (!g) continue;
    const key = g.map((x) => `${x.kind}${x.x}-${x.to}-${x.depth}`).join("|");
    b.add(doc.line(n).from, doc.line(n).from, Decoration.widget({ widget: new GuideWidget(g, key), side: -1 }));
  }
  return b.finish();
}

export const treeLines = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = build(view); }
    update(u: ViewUpdate) { if (u.docChanged) this.decorations = build(u.view); }
  },
  { decorations: (v) => v.decorations },
);

// ── Long lines wrap under their own branch ────────────────────
// When a line is too long and wraps, the rest of it lines up under the line's own
// text (plus 2), instead of jumping back to the left edge and breaking the tree.
const columns = (ws: string) => [...ws].reduce((n, c) => n + (c === "\t" ? 4 : 1), 0);
const hangs = new Map<number, Decoration>();
const hang = (n: number) => hangs.get(n) ?? (hangs.set(n, Decoration.line({
  attributes: { style: `padding-left: calc(6px + ${n}ch); text-indent: -${n}ch` },
})), hangs.get(n)!);

function buildHang(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    if (!line.text.trim()) continue;
    b.add(line.from, line.from, hang(columns(/^[ \t]*/.exec(line.text)![0]) + 2));
  }
  return b.finish();
}

export const wrapUnderBranch = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = buildHang(view); }
    update(u: ViewUpdate) { if (u.docChanged) this.decorations = buildHang(u.view); }
  },
  { decorations: (v) => v.decorations },
);

/** Enter keeps the indent of the line you're on, so the next line stays on the same branch. */
export function keepIndent(view: EditorView) {
  const { state } = view;
  const line = state.doc.lineAt(state.selection.main.head);
  const ws = /^[ \t]*/.exec(line.text)![0];
  view.dispatch(state.replaceSelection("\n" + ws), { scrollIntoView: true, userEvent: "input" });
  return true;
}

// ── Folding a code family ─────────────────────────────────────
// A line with more-indented lines below it is a parent: its arrow in the gutter
// folds everything inside it (its whole family) into one line.

const indentOf = (text: string) => /^[ \t]*/.exec(text)![0].length;

export const familyFold = foldService.of((state, lineStart) => {
  const line = state.doc.lineAt(lineStart);
  if (!line.text.trim() || /^\s*--/.test(line.text)) return null;
  const own = indentOf(line.text);
  let last = line.number;
  for (let n = line.number + 1; n <= state.doc.lines; n++) {
    const t = state.doc.line(n).text;
    if (!t.trim()) continue; // blank lines stay with the family if more of it follows
    if (indentOf(t) <= own) break;
    last = n;
  }
  if (last === line.number) return null;
  return { from: line.to, to: state.doc.line(last).to };
});

export const folding = [
  codeFolding({ placeholderText: "…" }),
  foldGutter({
    markerDOM(open) {
      const s = document.createElement("span");
      s.className = `fold-arrow${open ? "" : " shut"}`;
      s.textContent = "▾";
      s.title = open ? "Fold this family" : "Unfold";
      return s;
    },
  }),
  familyFold,
  keymap.of(foldKeymap),
];
