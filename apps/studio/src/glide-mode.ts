// A small Glide language mode for CodeMirror 6, driven by Flash's own lexer.
// It colors tokens, colors brackets by how deep they are, highlights the
// matching pair under the cursor, underlines mistakes, and turns -> into →.

import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder, type Extension } from "@codemirror/state";
import { lex, parse, type ParseResult, type Token } from "@glide-dev/flash";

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

function decorate(view: EditorView, result: ParseResult): DecorationSet {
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
  // underline the parser's mistake (lexer mistakes are already error tokens)
  for (const e of result.errors) {
    if (!tokens.some((t) => t.type === "error")) {
      const from = Math.min(e.start, view.state.doc.length);
      const to = Math.min(Math.max(e.end, from + 1), view.state.doc.length);
      if (to > from) ranges.push({ from, to, cls: "g-syn-err" });
    }
  }
  ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  const b = new RangeSetBuilder<Decoration>();
  for (const r of ranges) b.add(r.from, r.to, m(r.cls));
  return b.finish();
}

/** The Glide language: pass a callback to hear every new parse (for the tree and errors). */
export function glide(onParse: (r: ParseResult) => void): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      result: ParseResult;
      constructor(view: EditorView) {
        this.result = parse(view.state.doc.toString());
        this.decorations = decorate(view, this.result);
        queueMicrotask(() => onParse(this.result));
      }
      update(u: ViewUpdate) {
        if (u.docChanged) {
          this.result = parse(u.state.doc.toString());
          onParse(this.result);
        }
        if (u.docChanged || u.selectionSet) this.decorations = decorate(u.view, this.result);
      }
    },
    { decorations: (v) => v.decorations },
  );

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

  return [plugin, arrow];
}

