// The Components page: each of the 15 components (and each motion) as its Glide code
// next to the real thing, built by Flash and run by the runtime. No mockups.

import * as runtime from "@glide-dev/runtime/src/index";
import { compile, lex, COMPONENT_HELP } from "@glide-dev/flash";
import { components, more, motions, threeD, type Tile } from "@glide-dev/flash/examples/gallery";
import "./phone"; // pretend internet for example.com

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Color the code the same way the editor does. */
function colorize(code: string) {
  const { tokens } = lex(code);
  let out = "", at = 0;
  for (const t of tokens) {
    if (t.start < at || t.end <= t.start) continue;
    const cls = t.type === "component" ? "comp" : t.type === "string" ? "str"
      : t.type === "number" || t.type === "hex" ? "num"
      : t.type === "symbol" || t.type === "op" || t.type === "keyword" ? "sym" : "";
    out += esc(code.slice(at, t.start)) + (cls ? `<span class="g-syn-${cls}">${esc(code.slice(t.start, t.end))}</span>` : esc(code.slice(t.start, t.end)));
    at = t.end;
  }
  return out + esc(code.slice(at));
}

const ABOUT: Record<string, string> = {
  "Lift (built in)": "Anything with → presses in when tapped. A Card with → also lifts when the mouse is on it. You write nothing.",
  "hover: glow": "A soft accent glow when the mouse is on it. hover: can be lift, glow or none.",
  tilt: "Leans toward your mouse or finger, in 3D.",
  flip: "Tap to turn the Card over. The first Card inside is the front, the second is the back.",
  swipe: "Add swipe to a List and its rows become slides you swipe through, one at a time.",
  "on: scroll": "The animation waits until you scroll to it, then plays.",
  depth: "Floats above the page and drifts a little as you scroll.",
};

function tile(t: Tile, i: number, motion: boolean) {
  const f = document.createElement("figure");
  f.className = `tile${t.tall ? " tall" : ""}`;
  const about = motion ? ABOUT[t.name] : COMPONENT_HELP[t.name];
  f.innerHTML = `<figcaption><b>${motion ? "" : `<i>${String(i + 1).padStart(2, "0")}</i>`}${esc(t.name)}</b><span>${esc((about ?? "").replace(/^./, (c) => c.toUpperCase()))}</span></figcaption>
    <pre class="code">${colorize(t.code)}</pre><div class="tile-screen"></div>`;
  const host = f.querySelector<HTMLElement>(".tile-screen")!;
  const r = compile(t.code);
  if (r.code) runtime.start(host, new Function("$", r.code)(runtime));
  else host.textContent = r.problems[0]?.message ?? "This one didn't build.";
  return f;
}

let done = false;
export function mountGallery() {
  if (done) return;
  done = true;
  document.getElementById("gallery")!.replaceChildren(...components.map((t, i) => tile(t, i, false)));
  document.getElementById("gallery-more")!.replaceChildren(...more.map((t, i) => tile(t, components.length + i, false)));
  document.getElementById("gallery-motion")!.replaceChildren(...motions.map((t, i) => tile(t, i, true)));
  document.getElementById("gallery-3d")!.replaceChildren(...threeD.map((t, i) => tile(t, i, true)));
}
