// Studio's Code page: a Glide editor on the left, Flash's reading of it on the right.

import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import type { ParseResult, Program } from "@glide-dev/flash";
import { renderTree } from "./tree-view";
import { glide } from "./glide-mode";
import studioHome from "@glide-dev/flash/examples/studio-home.glide?raw";
import studioSettings from "@glide-dev/flash/examples/studio-settings.glide?raw";
import referenceHome from "@glide-dev/flash/examples/reference-home.glide?raw";

export const samples: Record<string, string> = {
  Home: studioHome,
  Settings: studioSettings,
  "Map reference": referenceHome,
  Counter: `-- A tiny counter. Try breaking it!\ncount is 0\n\nScreen(Counter)\n  Title("You tapped " count " times"){huge}\n  Button("Add one"){teal} -> count is count + 1\n  Button("Reset"){ghost} → count is 0 if not count is 0\n`,
};

const SAVE_KEY = "glide-studio-code";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function mountCode() {
  const host = document.getElementById("editor")!;
  const treeEl = document.getElementById("tree")!;
  const errEl = document.getElementById("errors")!;
  const statusEl = document.getElementById("code-status")!;
  const collapsed = new Set<string>(); // tree branches the user folded, kept across re-renders
  let lastGood: Program | null = null;

  let saved: string | null = null;
  try { saved = localStorage.getItem(SAVE_KEY); } catch { /* private mode: fine */ }

  const jumpTo = (start: number, end: number) => {
    const len = view.state.doc.length;
    view.dispatch({ selection: { anchor: Math.min(start, len), head: Math.min(end, len) }, scrollIntoView: true });
    view.focus();
  };

  function draw(p: Program, stale: boolean) {
    treeEl.classList.toggle("stale", stale);
    treeEl.innerHTML = renderTree(p, collapsed);
  }

  function onParse(r: ParseResult) {
    try { localStorage.setItem(SAVE_KEY, view?.state.doc.toString() ?? ""); } catch { /* ignore */ }
    if (r.program) {
      lastGood = r.program;
      draw(lastGood, false);
      const n = r.program.body.length;
      statusEl.className = "code-status ok";
      statusEl.textContent = `✓ Flash read ${n} top-level part${n === 1 ? "" : "s"} with no mistakes`;
      errEl.hidden = true;
    } else {
      if (lastGood) draw(lastGood, true);
      statusEl.className = "code-status bad";
      statusEl.textContent = "✗ Flash got stuck. The tree shows the last version that made sense.";
      errEl.hidden = false;
      errEl.innerHTML = r.errors.map((e) => `<button class="err" data-s="${e.start}" data-e="${e.end}"><b>!</b><span>${esc(e.message)}</span></button>`).join("");
    }
  }

  const view: EditorView = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: saved ?? samples.Home!,
      extensions: [
        lineNumbers(), history(), drawSelection(), highlightActiveLine(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Glide code", spellcheck: "false" }),
        glide(onParse),
      ],
    }),
  });

  // fold a branch, or click any card or chip to select its code
  for (const el of [treeEl, errEl]) el.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const fold = target.closest<HTMLElement>("[data-fold]");
    if (fold) {
      const path = fold.dataset.fold!;
      collapsed.has(path) ? collapsed.delete(path) : collapsed.add(path);
      if (lastGood) draw(lastGood, treeEl.classList.contains("stale"));
      return;
    }
    const b = target.closest<HTMLElement>("[data-s]");
    if (!b) return;
    e.preventDefault();
    jumpTo(Number(b.dataset.s), Number(b.dataset.e));
  });

  // sample picker
  const picker = document.getElementById("samples")!;
  picker.innerHTML = Object.keys(samples).map((k) => `<button data-sample="${esc(k)}">${esc(k)}</button>`).join("");
  picker.addEventListener("click", (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>("[data-sample]")?.dataset.sample;
    if (!k) return;
    collapsed.clear();
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: samples[k]! } });
  });

  // let the demo (and curious users) drive the editor from the console
  (window as unknown as { glideEditor: EditorView }).glideEditor = view;
  return view;
}
