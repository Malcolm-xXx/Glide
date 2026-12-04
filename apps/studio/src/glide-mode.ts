// A small Glide language mode for CodeMirror 6, driven by Flash's own lexer.
// It colors tokens, colors brackets by how deep they are, highlights the
// matching pair under the cursor, underlines mistakes, and turns -> into →.

import { Decoration, EditorView, ViewPlugin, hoverTooltip, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder, type Extension } from "@codemirror/state";
import { lex, check, explainToken, type CheckResult, type Token } from "@glide-dev/flash";

const SIZE_WORDS = new Set(["small", "normal", "large", "huge", "giant"]);
const OPEN: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
const CLOSERS = new Set([")", "}", "]"]);

const mark = (cls: string) => Decoration.mark({ class: cls });
const marks = new Map<string, Decoration>();
const m = (cls: string) => marks.get(cls) ?? (marks.set(cls, mark(cls)), marks.get(cls)!);

/** Work out a color class for each token, plus which brackets pair up. */
export function classify(tokens: Token[]) {
  // names declared as values (`count is 0`) and loop names (`each app in …`) are state: blue
  const state = new Set<string>();
  tokens.forEach((t, i) => {
    const nx = tokens[i + 1];
    if (t.type === "word" && t.newline && nx?.type === "keyword" && nx.value === "is") state.add(t.value);
    if (t.type === "word" && t.value === "each" && tokens[i + 1]?.type === "word") state.add(tokens[i + 1]!.value);
  });

  const classes: string[] = [];
  const pairs = new Map<number, number>();
  const stack: { i: number; v: string }[] = [];
  let styleDepth = 0; // inside { } size words are coral

  tokens.forEach((t, i) => {
    let cls = "";
    const nx = tokens[i + 1];
    switch (t.type) {
      case "component": cls = "g-syn-comp"; break;
      case "string": cls = "g-syn-str"; break;
      case "number":
      case "hex": cls = "g-syn-num"; break;
      case "keyword":
      case "op": cls = "g-syn-sym"; break;
      case "error": cls = "g-syn-err"; break;
      case "word": {
        const head = t.value.split(".")[0]!;
        const prev = tokens[i - 1];
        if (prev?.type === "op" && prev.value === "/" && prev.end === t.start) cls = "g-syn-sym"; // part of a /route
        else if (styleDepth > 0 && SIZE_WORDS.has(t.value)) cls = "g-syn-num";
        else if ((t.value === "then" || t.value === "catch") && nx?.value === ":") cls = "g-syn-sym";
        else if (t.value === "each" || (t.value === "in" && tokens[i - 2]?.value === "each")) cls = "g-syn-sym";
        else if (state.has(head)) cls = "g-syn-state";
        break;
      }
      case "symbol":
        if (t.value in OPEN) {
          cls = `g-syn-b${stack.length % 3}`;
          stack.push({ i, v: t.value });
          if (t.value === "{") styleDepth++;
        } else if (CLOSERS.has(t.value)) {
          const top = stack[stack.length - 1];
          if (top && OPEN[top.v] === t.value) {
            stack.pop();
            cls = `g-syn-b${stack.length % 3}`;
            pairs.set(i, top.i).set(top.i, i);
            if (t.value === "}") styleDepth = Math.max(0, styleDepth - 1);
          } else cls = "g-syn-err";
        } else cls = t.value === "," ? "g-syn-comma" : "g-syn-sym";
        break;
    }
    classes.push(cls);
  });
  for (const open of stack) classes[open.i] = "g-syn-err"; // never closed
  return { classes, pairs };
}

function decorate(view: EditorView, result: CheckResult, source: { from: number; to: number } | null): DecorationSet {
  const tokens = result.tokens;
  const comments = lex(view.state.doc.toString(), { comments: true }).tokens.filter((t) => t.type === "comment");
  const { classes, pairs } = classify(tokens);

  // the bracket touching the cursor, and its partner
  const head = view.state.selection.main.head;
  const lit = new Set<number>();
  const touching = tokens.findIndex((t) => t.type === "symbol" && (t.value in OPEN || CLOSERS.has(t.value)) && (t.start === head || t.end === head));
  if (touching >= 0 && pairs.has(touching)) lit.add(touching).add(pairs.get(touching)!);

  const ranges: { from: number; to: number; cls: string }[] = [];
  tokens.forEach((t, i) => {
    const cls = [classes[i], lit.has(i) ? "g-syn-match" : ""].filter(Boolean).join(" ");
    if (cls) ranges.push({ from: t.start, to: t.end, cls });
  });
  for (const c of comments) ranges.push({ from: c.start, to: c.end, cls: "g-syn-note" });
  // underline mistakes (lexer mistakes are already error tokens): errors red, warnings amber
  const lexed = tokens.some((t) => t.type === "error");
  for (const e of result.problems) {
    if (lexed && e.level === "error") continue;
    const from = Math.min(e.start, view.state.doc.length);
    const to = Math.min(Math.max(e.end, from + 1), view.state.doc.length);
    if (to > from) ranges.push({ from, to, cls: e.level === "error" ? "g-syn-err" : "g-syn-warn" });
  }
  // while hovering a value, light up where it was set up
  if (source) ranges.push({ ...source, cls: "g-syn-source" });
  ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  const b = new RangeSetBuilder<Decoration>();
  for (const r of ranges) b.add(r.from, r.to, m(r.cls));
  return b.finish();
}

/** The Glide language: pass a callback to hear every new check (for the tree and errors). */
export function glide(onCheck: (r: CheckResult) => void): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      result: CheckResult;
      source: { from: number; to: number } | null = null;
      constructor(readonly view: EditorView) {
        this.result = check(view.state.doc.toString());
        this.decorations = decorate(view, this.result, null);
        queueMicrotask(() => onCheck(this.result));
      }
      update(u: ViewUpdate) {
        if (u.docChanged) {
          this.result = check(u.state.doc.toString());
          this.source = null;
          onCheck(this.result);
        }
        if (u.docChanged || u.selectionSet) this.decorations = decorate(u.view, this.result, this.source);
      }
      /** Light up (or stop lighting up) where a hovered value was set up. */
      showSource(range: { from: number; to: number } | null) {
        if (range?.from === this.source?.from && range?.to === this.source?.to) return;
        this.source = range;
        this.decorations = decorate(this.view, this.result, range);
        this.view.dispatch({}); // redraw
      }
    },
    {
      decorations: (v) => v.decorations,
      eventHandlers: {
        mousemove(e, view) {
          const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }, false);
          const use = this.result.uses.find((u) => pos >= u.start && pos <= u.end);
          this.showSource(use ? { from: use.decl.start, to: use.decl.end } : null);
        },
        mouseleave() { this.showSource(null); },
      },
    },
  );

  // Hover to explain: what a word or symbol means, any mistake on it, and where a value comes from
  const hover = hoverTooltip((view, pos, side) => {
    const r = view.plugin(plugin)?.result;
    if (!r) return null;
    const t = r.tokens.find((x) => pos >= x.start && pos <= x.end && !(side < 0 && pos === x.start) && !(side > 0 && pos === x.end));
    const problems = r.problems.filter((p) => pos >= p.start && pos <= Math.max(p.end, p.start + 1));
    const use = r.uses.find((u) => pos >= u.start && pos <= u.end);
    const lines: { cls: string; text: string }[] = [];
    if (t) {
      const head = t.type === "word" ? t.value.split(".")[0]! : t.value;
      if (use) {
        const how = use.decl.how === "each" ? `one item from the List on line ${use.decl.line}`
          : use.decl.how === "input" ? `a value its ${view.state.doc.lineAt(use.decl.start).text.trim().split("(")[0]} changes, from line ${use.decl.line}`
          : `a value that can change, set up on line ${use.decl.line}`;
        lines.push({ cls: "tip-what", text: `${t.value}: ${t.value !== use.name ? `part of ${use.name}, ` : ""}${how}` });
      } else {
        const what = explainToken(t);
        if (what) lines.push({ cls: "tip-what", text: `${t.type === "string" ? "\"…\"" : head}: ${what}` });
      }
    }
    for (const p of problems) lines.push({ cls: p.level === "error" ? "tip-err" : "tip-warn", text: p.message });
    if (!lines.length) return null;
    return {
      pos: t?.start ?? pos,
      end: t?.end ?? pos,
      above: true,
      create() {
        const dom = document.createElement("div");
        dom.className = "glide-tip";
        for (const l of lines) {
          const p = document.createElement("div");
          p.className = l.cls;
          p.textContent = l.text;
          dom.append(p);
        }
        return { dom };
      },
    };
  }, { hoverTime: 250 });

  // Typing -> becomes → (the spec's decision #2)
  // (works for one key at a time and for pasted or auto-typed text)
  const arrow = EditorView.inputHandler.of((view, from, to, text) => {
    const back = Math.min(2, from);
    const before = view.state.sliceDoc(from - back, from);
    const joined = before + text;
    const replaced = joined.replace(/(^|[^-])->/g, "$1→");
    if (replaced === joined) return false;
    view.dispatch({
      changes: { from: from - back, to, insert: replaced },
      selection: { anchor: from - back + replaced.length },
      userEvent: "input.type",
    });
    return true;
  });

  return [plugin, arrow, hover];
}

