// Sandbox's Code page: a Glide editor on the left, Flash's reading of it on the right.

import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { outline, type Outline, type CheckResult } from "@glide-dev/flash";
import { glide } from "./glide-mode";
import { treeLines, keepIndent, folding, wrapUnderBranch } from "./tree-guides";
import { mountPhone } from "./phone";
import counter from "@glide-dev/flash/examples/counter.glide?raw";
import studioHome from "@glide-dev/flash/examples/studio-home.glide?raw";
import studioSettings from "@glide-dev/flash/examples/studio-settings.glide?raw";
import referenceHome from "@glide-dev/flash/examples/reference-home.glide?raw";
import twoScreens from "@glide-dev/flash/examples/two-screens.glide?raw";
import motion from "@glide-dev/flash/examples/motion.glide?raw";
import gem from "@glide-dev/flash/examples/gem.glide?raw";
import space from "@glide-dev/flash/examples/space.glide?raw";

export const samples: Record<string, string> = {
  Home: studioHome,
  Settings: studioSettings,
  "Old bracket style": referenceHome,
  Counter: counter,
  "Three screens": twoScreens,
  Motion: motion,
  "3D": gem,
  "3D Scene": space,
};

const SAVE_KEY = "glide-studio-code-v5"; // new key each time the samples change shape
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function mountCode() {
  const host = document.getElementById("editor")!;
  const treeEl = document.getElementById("tree")!;
  const errEl = document.getElementById("errors")!;
  const statusEl = document.getElementById("code-status")!;
  const collapsed = new Set<string>(); // tree branches the user folded, kept across re-renders
  let lastGood: Outline | null = null;

  let saved: string | null = null;
  try { saved = localStorage.getItem(SAVE_KEY); } catch { /* private mode: fine */ }

  const jumpTo = (start: number, end: number) => {
    const len = view.state.doc.length;
    view.dispatch({ selection: { anchor: Math.min(start, len), head: Math.min(end, len) }, scrollIntoView: true });
    view.focus();
  };

  function renderTree(o: Outline, stale: boolean) {
    const node = (n: Outline, path: string): string => {
      const kind = n.note === "component" ? "comp" : n.note === "text" ? "str" : n.note.startsWith("number") || n.note === "color" || n.note === "size" ? "num"
        : ["does", "only when", "or, if missing", "looks like", "which is", "with this value"].includes(n.note) ? "sym" : "plain";
      const label = `<span class="t-label t-${kind}">${esc(n.label)}</span><span class="t-note">${esc(n.note)}</span><button class="t-line" data-s="${n.start}" data-e="${n.end}" title="Show in the editor">line ${n.line}</button>`;
      if (!n.children.length) return `<div class="t-leaf">${label}</div>`;
      return `<details data-path="${path}"${collapsed.has(path) ? "" : " open"}><summary>${label}</summary>${n.children.map((c, i) => node(c, `${path}.${i}`)).join("")}</details>`;
    };
    treeEl.classList.toggle("stale", stale);
    treeEl.innerHTML = node(o, "0");
  }

  const phone = mountPhone(() => view);

  function onCheck(r: CheckResult) {
    phone.update(r);
    try { localStorage.setItem(SAVE_KEY, view?.state.doc.toString() ?? ""); } catch { /* ignore */ }
    const errors = r.problems.filter((p) => p.level === "error").length;
    const warnings = r.problems.length - errors;
    const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
    if (r.program) {
      lastGood = outline(r.program);
      renderTree(lastGood, false);
      const n = r.program.body.length;
      if (errors) {
        statusEl.className = "code-status bad";
        statusEl.textContent = `✗ Flash read ${plural(n, "top-level part")}, but found ${plural(errors, "mistake")}${warnings ? ` and ${plural(warnings, "note")}` : ""}.`;
      } else {
        statusEl.className = `code-status ${warnings ? "warn" : "ok"}`;
        statusEl.textContent = `✓ Flash read ${plural(n, "top-level part")} with no mistakes${warnings ? ` (${plural(warnings, "note")} below)` : ""}`;
      }
    } else {
      if (lastGood) renderTree(lastGood, true);
      statusEl.className = "code-status bad";
      statusEl.textContent = "✗ Flash got stuck. The tree shows the last version that made sense.";
    }
    errEl.hidden = r.problems.length === 0;
    errEl.innerHTML = r.problems.map((e) => `<button class="err ${e.level}" data-s="${e.start}" data-e="${e.end}"><b>${e.level === "error" ? "!" : "i"}</b><span>${esc(e.message)}</span></button>`).join("");
  }

  const view: EditorView = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: saved ?? samples.Home!,
      extensions: [
        lineNumbers(), history(), drawSelection(), highlightActiveLine(),
        keymap.of([{ key: "Enter", run: keepIndent }, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Glide code", spellcheck: "false" }),
        glide(onCheck),
        treeLines,
        wrapUnderBranch,
        folding,
        phone.extensions,
      ],
    }),
  });

  // clicking a "line N" in the tree or an error selects that code
  for (const el of [treeEl, errEl]) el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-s]");
    if (!b) return;
    e.preventDefault();
    jumpTo(Number(b.dataset.s), Number(b.dataset.e));
  });
  treeEl.addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    if (d.open) collapsed.delete(d.dataset.path!); else collapsed.add(d.dataset.path!);
  }, true);

  // Phone / tree / JavaScript tabs
  const tabs = document.querySelector(".view-tabs")!;
  tabs.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-view]");
    if (!b) return;
    for (const t of tabs.querySelectorAll<HTMLElement>("[data-view]")) t.setAttribute("aria-selected", String(t === b));
    for (const v of document.querySelectorAll<HTMLElement>(".view")) v.hidden = v.dataset.view !== b.dataset.view;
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
