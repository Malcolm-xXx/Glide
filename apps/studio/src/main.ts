import "@glide-dev/runtime/src/tokens.css";
import "@glide-dev/runtime/src/fluid.css";
import "./studio.css";
import * as runtime from "@glide-dev/runtime/src/index";
import { sizeWords, colorNames } from "@glide-dev/runtime/src/index";
import { compile } from "@glide-dev/flash";
import studioHome from "@glide-dev/flash/examples/studio-home.glide?raw";
import studioSettings from "@glide-dev/flash/examples/studio-settings.glide?raw";
import { mountCode } from "./code";
import { mountTests } from "./tests-page";
import { mountGallery } from "./gallery";
import "./phone"; // pretend internet for example.com

const $ = (id: string) => document.getElementById(id)!;
const root = document.documentElement;
const cssVar = (name: string) => getComputedStyle(root).getPropertyValue(name).trim();

// ── Theme switch ─────────────────────────────────────────────
function setTheme(t: string) {
  root.dataset.theme = t;
  document.querySelectorAll<HTMLButtonElement>(".theme button").forEach((b) => {
    const on = b.dataset.set === t;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", String(on));
  });
  const dm = document.getElementById("dark-toggle") as HTMLInputElement | null;
  if (dm) dm.checked = t !== "light";
  renderSwatches();
}
document.querySelectorAll<HTMLButtonElement>(".theme button").forEach((b) =>
  b.addEventListener("click", () => setTheme(b.dataset.set!)),
);

// ── Swatches ────────────────────────────────────────────────
const themeVars: [string, string][] = [
  ["--g-bg", "Background"], ["--g-surface", "Surface"], ["--g-raised", "Raised"],
  ["--g-line", "Line"], ["--g-text", "Text"], ["--g-muted", "Muted text"],
  ["--g-subtle", "Subtle"], ["--g-accent", "Accent"], ["--g-accent-text", "Accent text"],
];
function swatch(label: string, value: string, sub: string) {
  const b = document.createElement("button");
  b.className = "swatch";
  b.innerHTML = `<div class="chip" style="background:${value}"></div><div class="meta"><b>${label}</b><span>${value.toUpperCase()}</span><span>${sub}</span></div>`;
  b.addEventListener("click", () => {
    navigator.clipboard?.writeText(value).catch(() => {});
    toast(`Copied ${value.toUpperCase()}`, document.body, "copied");
  });
  return b;
}
function renderSwatches() {
  $("named").replaceChildren(...colorNames.map((n) => swatch(n, cssVar(`--g-${n}`), `{${n}}`)));
  $("theme").replaceChildren(...themeVars.map(([v, l]) => swatch(l, cssVar(v), v)));
}

// ── Size words ──────────────────────────────────────────────
$("sizes").innerHTML = Object.entries(sizeWords)
  .map(([w, px]) => `<div class="size"><div class="k">${w} · ${px}</div><div class="v" style="font-size:${px}px">If you can describe it</div></div>`)
  .join("");

// ── Toast helper for Sandbox itself (copying a swatch) ──
function toast(msg: string, host: HTMLElement, extra = "") {
  host.querySelector(":scope > .g-toast")?.remove();
  const t = document.createElement("div");
  t.className = `g-toast g-animate-slide-up ${extra}`;
  t.setAttribute("role", "status");
  t.innerHTML = `<span style="color:var(--g-accent-text)">◈</span><span>${msg}</span>`;
  host.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// ── Two live phones: the real components, built by Flash from the code under each ──
function phone(id: string, code: string) {
  const r = compile(code);
  if (r.code) runtime.start($(id), new Function("$", r.code)(runtime));
  $(`${id}-code`).textContent = code.trimEnd(); // the same files Flash's tests read
}
phone("home", studioHome);
phone("forms", studioSettings);


// ── The 15 components ───────────────────────────────────────
const comps = ["Screen","Nav","Card","Title","Text","Button","Image","Badge","Input","List","Toggle","Divider","Loader","Toast","Sheet"];
$("chips").innerHTML = comps.map((c, i) => `<span><b>${String(i + 1).padStart(2, "0")}</b>${c}</span>`).join("");

setTheme("dark");

// ── Pages: Design · Code · Tests (the address bar remembers which one) ──
const mounted = new Set<string>();
function showPage(page: string) {
  if (!document.getElementById(`page-${page}`)) page = "design";
  document.querySelectorAll<HTMLElement>("main.page").forEach((m) => (m.hidden = m.id !== `page-${page}`));
  document.querySelectorAll<HTMLButtonElement>(".tab[data-page]").forEach((b) => {
    const on = b.dataset.page === page;
    b.classList.toggle("on", on);
    on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  });
  if (page === "code" && !mounted.has(page)) mountCode();
  if (page === "components") mountGallery();
  if (page === "tests") mountTests(); // re-read results every visit
  mounted.add(page);
  if (location.hash.slice(1) !== page) history.replaceState(null, "", `#${page}`);
}
document.querySelectorAll<HTMLButtonElement>(".tab[data-page]").forEach((b) => b.addEventListener("click", () => showPage(b.dataset.page!)));
window.addEventListener("hashchange", () => showPage(location.hash.slice(1)));
showPage(location.hash.slice(1) || "design");
