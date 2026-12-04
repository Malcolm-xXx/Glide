import "@glide-dev/runtime/src/tokens.css";
import "@glide-dev/runtime/src/fluid.css";
import "./studio.css";
import { iconFor, sizeWords, colorNames } from "@glide-dev/runtime/src/index";
import studioHome from "@glide-dev/flash/examples/studio-home.glide?raw";
import studioSettings from "@glide-dev/flash/examples/studio-settings.glide?raw";
import { mountCode } from "./code";
import { mountTests } from "./tests-page";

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

// ── Toast helper (the real Toast component arrives in batch 5) ──
function toast(msg: string, host: HTMLElement, extra = "") {
  host.querySelector(":scope > .g-toast")?.remove();
  const t = document.createElement("div");
  t.className = `g-toast g-animate-slide-up ${extra}`;
  t.setAttribute("role", "status");
  t.innerHTML = `<span style="color:var(--g-accent-text)">◈</span><span>${msg}</span>`;
  host.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// ── Sheet helper ────────────────────────────────────────────
function sheet(host: HTMLElement, inner: string) {
  const bd = document.createElement("div");
  bd.className = "g-sheet-backdrop g-animate-fade";
  bd.innerHTML = `<div class="g-sheet g-animate-slide-up" role="dialog" aria-modal="true">${inner}<button class="g-button g-ghost" data-close>Close</button></div>`;
  bd.addEventListener("click", (e) => {
    if (e.target === bd || (e.target as HTMLElement).closest("[data-close]")) bd.remove();
  });
  host.appendChild(bd);
  bd.querySelector<HTMLButtonElement>("[data-close]")?.focus();
}

// ── Nav ─────────────────────────────────────────────────────
function nav(host: HTMLElement, tabs: string[], onPick: (t: string) => void) {
  const n = document.createElement("nav");
  n.className = "g-nav";
  n.setAttribute("aria-label", "Main");
  tabs.forEach((t, i) => {
    const a = document.createElement("a");
    a.href = "#";
    a.setAttribute("aria-label", t);
    a.innerHTML = iconFor(t).html;
    if (i === 0) a.setAttribute("aria-current", "page");
    a.addEventListener("click", (e) => {
      e.preventDefault();
      n.querySelectorAll("a").forEach((x) => x.removeAttribute("aria-current"));
      a.setAttribute("aria-current", "page");
      onPick(t);
    });
    n.appendChild(a);
  });
  host.appendChild(n);
}

// ── Phone 1: the reference Home screen from the build map ───
const art = `<div class="g-image" role="img" aria-label="Pulse Notes cover" style="background:
  radial-gradient(circle at 25% 30%, var(--g-teal) 0 18%, transparent 19%),
  radial-gradient(circle at 70% 65%, var(--g-purple) 0 26%, transparent 27%),
  var(--g-raised)"></div>`;
function renderHome(page = "Home") {
  const s = $("home");
  s.innerHTML = `
    <p class="g-text g-gray" style="font-size:var(--g-small)">${page === "Home" ? "Good morning" : page}</p>
    <h1 class="g-title" style="font-size:var(--g-huge)">${page === "Home" ? "Today" : page}</h1>
    <article class="g-card g-animate-slide-up">
      ${art}
      <span class="g-badge">Editor Pick</span>
      <h2 class="g-title">Pulse Notes</h2>
      <p class="g-text g-gray">Notes that think with you. Works offline.</p>
      <div class="g-row">
        <button class="g-button" id="install">Install</button>
        <button class="g-button g-ghost" id="details">Details</button>
      </div>
    </article>
    <h2 class="g-title" style="font-size:20px;margin-top:8px">New this week</h2>
    <ul class="g-list">
      ${["Tide Timer", "Budget Buddy", "Lagos Eats"].map((n, i) => `
      <li><span style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb, var(--g-${["amber","blue","coral"][i]}) 22%, transparent);color:var(--g-${["amber","blue","coral"][i]});font-weight:700">${n[0]}</span>
      <span style="flex:1"><b>${n}</b><br><span class="g-gray" style="font-size:var(--g-small)">${["Focus in 25 minutes","Spend smarter","Find food near you"][i]}</span></span>
      <span class="g-badge" style="--g-badge:var(--g-gray);--g-badge-text:var(--g-muted)">Free</span></li>`).join("")}
    </ul>`;
  const install = s.querySelector<HTMLButtonElement>("#install")!;
  install.addEventListener("click", () => {
    if (install.dataset.done) return;
    install.dataset.done = "1";
    install.textContent = "Installed ✓";
    install.classList.add("g-ghost");
    toast("Pulse Notes installed", s);
  });
  s.querySelector("#details")!.addEventListener("click", () =>
    sheet(s, `<h2 class="g-title">Pulse Notes</h2><p class="g-text g-gray">By Ada Studio · 4.8 ★ · 12k installs</p><hr class="g-divider"><p class="g-text">A note app that works without internet and syncs when you're back online.</p>`),
  );
  nav(s, ["Home", "Apps", "Saved", "Profile"], (t) => { renderHome(t); });
  if (page !== "Home") s.querySelectorAll<HTMLAnchorElement>(".g-nav a").forEach((a) =>
    a.getAttribute("aria-label") === page ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
renderHome();

$("home-code").textContent = studioHome.trimEnd(); // the same file Flash's tests read

// ── Phone 2: inputs, toggles, lists, loader, sheet ─────────
const f = $("forms");
f.innerHTML = `
  <h1 class="g-title" style="font-size:var(--g-huge)">Settings</h1>
  <label class="g-text g-gray" for="name" style="font-size:var(--g-small)">Your name</label>
  <input class="g-input" id="name" placeholder="Type your name" autocomplete="off">
  <p class="g-text" id="hello" style="font-size:var(--g-large);font-weight:700">Hello, friend 👋</p>
  <div class="g-card">
    <div class="g-toggle-row"><label for="dark-toggle">Dark mode</label><input type="checkbox" role="switch" class="g-toggle" id="dark-toggle" checked></div>
    <hr class="g-divider">
    <div class="g-toggle-row"><label for="n-toggle">Notifications</label><input type="checkbox" role="switch" class="g-toggle" id="n-toggle"></div>
  </div>
  <ul class="g-list">
    <li><span style="color:var(--g-accent-text)">${iconFor("Profile").html.replace("<svg", '<svg width="22" height="22"')}</span><span style="flex:1">Account</span><span class="g-gray">›</span></li>
    <li><span style="color:var(--g-accent-text)">${iconFor("Alerts").html.replace("<svg", '<svg width="22" height="22"')}</span><span style="flex:1">Alerts</span><span class="g-gray">›</span></li>
    <li><span style="color:var(--g-accent-text)">${iconFor("Saved").html.replace("<svg", '<svg width="22" height="22"')}</span><span style="flex:1">Saved apps</span><span class="g-gray">›</span></li>
  </ul>
  <div style="display:flex;align-items:center;gap:12px"><div class="g-loader" role="progressbar" aria-label="Loading"></div><span class="g-gray">Loading your apps…</span></div>
  <button class="g-button" id="open-sheet">Open a Sheet</button>`;
const nameInput = f.querySelector<HTMLInputElement>("#name")!;
nameInput.addEventListener("input", () => {
  $("hello").textContent = `Hello, ${nameInput.value.trim() || "friend"} 👋`;
});
f.querySelector<HTMLInputElement>("#dark-toggle")!.addEventListener("change", (e) =>
  setTheme((e.target as HTMLInputElement).checked ? "dark" : "light"),
);
f.querySelector<HTMLInputElement>("#n-toggle")!.addEventListener("change", (e) =>
  toast((e.target as HTMLInputElement).checked ? "Notifications on" : "Notifications off", f),
);
f.querySelector("#open-sheet")!.addEventListener("click", () =>
  sheet(f, `<h2 class="g-title">This is a Sheet</h2><p class="g-text g-gray">A drawer that slides up from the bottom. Tap outside or Close to dismiss it.</p>`),
);
nav(f, ["Home", "Search", "Alerts", "Settings"], () => {});
f.querySelectorAll<HTMLAnchorElement>(".g-nav a").forEach((a) =>
  a.getAttribute("aria-label") === "Settings" ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));

$("forms-code").textContent = studioSettings.trimEnd();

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
  if (page === "tests") mountTests(); // re-read results every visit
  mounted.add(page);
  if (location.hash.slice(1) !== page) history.replaceState(null, "", `#${page}`);
}
document.querySelectorAll<HTMLButtonElement>(".tab[data-page]").forEach((b) => b.addEventListener("click", () => showPage(b.dataset.page!)));
window.addEventListener("hashchange", () => showPage(location.hash.slice(1)));
showPage(location.hash.slice(1) || "design");
