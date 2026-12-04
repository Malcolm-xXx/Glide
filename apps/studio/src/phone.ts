// The live phone on the Code page: runs Flash's JavaScript with the real runtime,
// and links code ↔ screen through the line numbers Flash tags in dev mode.

import * as runtime from "@glide-dev/runtime/src/index";
import { generate, type CheckResult } from "@glide-dev/flash";
import { EditorView, Decoration, type DecorationSet } from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";

// ── Pretend internet: example web addresses get sample data ─────
const cover = (a: string, b: string, letter: string) =>
  "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><text x="160" y="112" font-family="system-ui" font-size="72" font-weight="700" fill="rgba(255,255,255,.9)" text-anchor="middle">${letter}</text></svg>`);
const APPS = [
  { name: "Tidy", tagline: "A calm home in ten minutes a day", cover: cover("#00C9A7", "#2F6BFF", "T"), installed: false, isNew: true },
  { name: "Pulse Notes", tagline: "Notes that keep up with you", cover: cover("#FF6B6B", "#9B5CFF", "P"), installed: true, isNew: false },
  { name: "Drift", tagline: "Sleep sounds that fade out", cover: cover("#FFB547", "#FF6B6B", "D"), installed: false, isNew: true },
];
runtime.setFetch(async (url) => {
  await new Promise((r) => setTimeout(r, 450)); // long enough to see the Loader
  if (!/example\.com/.test(url)) throw new Error("Studio only pretends for example.com addresses");
  return /featured|\/app\b|\/detail/.test(url) ? APPS[0] : APPS;
});

// ── Lighting up a line in the editor ────────────────────────
export const litLine = StateEffect.define<number | null>();
export const litLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(litLine)) {
      if (e.value === null || e.value > tr.state.doc.lines) deco = Decoration.none;
      else deco = Decoration.set([Decoration.line({ class: "glide-line-lit" }).range(tr.state.doc.line(e.value).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function mountPhone(view: () => EditorView) {
  const screen = document.getElementById("live")!;
  const frame = screen.parentElement!;
  const jsEl = document.getElementById("js")!;
  const note = document.getElementById("phone-note")!;
  let app: runtime.App | null = null;
  let timer = 0;

  function run(code: string) {
    const where = runtime.currentScreen();
    app?.stop();
    try {
      const def = new Function("$", code)(runtime);
      app = runtime.start(screen, def);
      if (where && def.screens[where]) app.go(`/${where}`); // stay on the screen you were looking at
      frame.classList.remove("stale");
    } catch (e) {
      note.textContent = `The phone hit a problem: ${(e as Error).message}`;
    }
  }

  /** Called on every check. Errors keep the last working phone, grayed out. */
  function update(r: CheckResult) {
    clearTimeout(timer);
    if (!r.ok || !r.program) { frame.classList.add("stale"); return; }
    const program = r.program;
    timer = window.setTimeout(() => {
      const code = generate(program, { dev: true });
      jsEl.textContent = generate(program, { format: "module" });
      run(code);
    }, 120);
  }

  // code → screen: the cursor's line glows on the phone
  function lightPhone(line: number | null) {
    for (const el of screen.querySelectorAll(".glide-lit")) el.classList.remove("glide-lit");
    if (line === null) return;
    for (const el of screen.querySelectorAll(`[data-line="${line}"]`)) el.classList.add("glide-lit");
  }
  const follow = EditorView.updateListener.of((u) => {
    if (u.selectionSet && u.view.hasFocus) lightPhone(u.state.doc.lineAt(u.state.selection.main.head).number);
  });

  // screen → code: tapping a part of the phone lights up its line (the tap still works)
  screen.addEventListener("click", (e) => {
    const part = (e.target as HTMLElement).closest<HTMLElement>("[data-line]");
    if (!part) return;
    const line = Number(part.dataset.line);
    const v = view();
    lightPhone(null);
    v.dispatch({ effects: [litLine.of(line), EditorView.scrollIntoView(v.state.doc.line(Math.min(line, v.state.doc.lines)).from, { y: "nearest" })] });
    clearTimeout((screen as unknown as { t?: number }).t);
    (screen as unknown as { t?: number }).t = window.setTimeout(() => v.dispatch({ effects: litLine.of(null) }), 1600);
  }, true);

  return { update, extensions: [litLineField, follow] };
}
