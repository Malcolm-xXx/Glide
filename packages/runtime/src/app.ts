// ◈ The runtime that Flash's generated code calls. Each function builds real DOM
// once, and signals update just the parts that change.

import { signal, effect, root, untrack, type Signal } from "./signals";
import { iconFor } from "./icons";

export type Get<T> = () => T;
/** What Flash worked out from { } and where the code came from. */
export interface Opts { line?: number; cls?: string[]; style?: Record<string, string>; tap?: () => void; label?: string }

// ── Values ───────────────────────────────────────────────────
const empty = (v: unknown) => v === undefined || v === null || v === "";
/** app.name, safely: missing parts give undefined, never a crash. */
export const at = (v: unknown, path: string[]) =>
  path.reduce<unknown>((o, k) => (o === null || o === undefined ? undefined : (o as Record<string, unknown>)[k]), v);
/** Turn a value into text for the screen. Missing values show as nothing. */
export const str = (v: unknown): string => (empty(v) ? "" : Array.isArray(v) ? `${v.length}` : String(v));
/** `a | b`: use b when a is missing. */
export const or = <T,>(v: T, fallback: () => T): T => (empty(v) ? fallback() : v);
/** `is` inside if: numbers compare as numbers, everything else as text. Missing counts as "". */
export function eq(a: unknown, b: unknown) {
  const x = empty(a) ? "" : a, y = empty(b) ? "" : b;
  if (x !== "" && y !== "" && !isNaN(Number(x)) && !isNaN(Number(y))) return Number(x) === Number(y);
  return String(x) === String(y);
}
/** A plain value used as a condition: empty, 0, false and empty lists are "no". */
export const truthy = (v: unknown) => !(empty(v) || v === false || v === 0 || v === "false" || (Array.isArray(v) && !v.length));
export function math(op: string, a: unknown, b: unknown) {
  const x = Number(a ?? 0), y = Number(b ?? 0);
  if (op === "+") return typeof a === "string" && isNaN(x) ? str(a) + str(b) : x + y;
  return op === "-" ? x - y : op === "*" ? x * y : y === 0 ? 0 : x / y;
}

// ── Data from the internet ───────────────────────────────────
export interface DataSignal<T = unknown> extends Get<T | undefined> { loading: Get<boolean>; failed: Get<string | null> }
let fetcher: (url: string) => Promise<unknown> = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
};
/** Studio (and tests) can pretend to be the internet. */
export function setFetch(fn: (url: string) => Promise<unknown>) { fetcher = fn; }

export function data<T = unknown>(url: string): DataSignal<T> {
  const value = signal<T | undefined>(undefined), loading = signal(true), failed = signal<string | null>(null);
  fetcher(url).then((v) => { value.set(v as T); loading.set(false); },
    () => { failed.set(`I couldn't load ${url}. Check the address, or your connection.`); loading.set(false); });
  return Object.assign(() => value(), { loading: () => loading(), failed: () => failed() });
}
const isData = (v: unknown): v is DataSignal => typeof v === "function" && "loading" in v;

// ── Building DOM ─────────────────────────────────────────────
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, o: Opts = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = [cls, ...(o.cls ?? [])].filter(Boolean).join(" ");
  for (const [k, v] of Object.entries(o.style ?? {})) e.style.setProperty(k, v);
  if (o.line) e.dataset.line = String(o.line);
  if (o.tap) {
    const tap = o.tap;
    e.addEventListener("click", (ev) => { ev.stopPropagation(); if (tag === "a") ev.preventDefault(); tap(); });
    if (tag !== "button" && tag !== "a") {
      e.tabIndex = 0;
      e.setAttribute("role", "button");
      e.classList.add("g-tappable");
      e.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tap(); } });
    }
  }
  return e;
}
/** Text that keeps itself up to date. */
function live(e: HTMLElement, text: Get<unknown>) {
  const t = document.createTextNode("");
  effect(() => { t.data = str(text()); });
  e.append(t);
  return e;
}
const add = (e: HTMLElement, kids: Node[]) => { e.append(...kids); return e; };

export const Screen = (o: Opts, kids: Node[]) => add(el("div", "g-screen", o), kids);
export const Card = (o: Opts, kids: Node[]) => add(el("div", "g-card", o), kids);
export const Title = (text: Get<unknown>, o: Opts) => live(el("h2", "g-title", o), text);
export const Text = (text: Get<unknown>, o: Opts) => live(el("p", "g-text", o), text);
export const Badge = (text: Get<unknown>, o: Opts) => live(el("span", "g-badge", o), text);
export const Button = (text: Get<unknown>, o: Opts) => live(el("button", "g-button", o), text);
export const Divider = (o: Opts) => el("hr", "g-divider", o);
export function Loader(text: Get<unknown> | undefined, o: Opts) {
  const e = el("div", "g-loader", o);
  e.setAttribute("role", "status");
  e.setAttribute("aria-label", str(text?.()) || "Loading");
  return e;
}
export function Image(src: Get<unknown>, about: Get<unknown> | undefined, lazy: boolean, o: Opts) {
  const e = el("img", "g-image", o);
  if (lazy) e.loading = "lazy";
  effect(() => { e.src = str(src()); });
  effect(() => { e.alt = str(about?.()); });
  return e;
}
export function Input(value: Signal<unknown>, hint: Get<unknown> | undefined, o: Opts) {
  const e = el("input", "g-input", o);
  e.type = "text";
  e.addEventListener("input", () => value.set(e.value));
  effect(() => { const v = str(value()); if (e.value !== v) e.value = v; });
  effect(() => { e.placeholder = str(hint?.()); e.setAttribute("aria-label", str(hint?.()) || "Text"); });
  return e;
}
export function Toggle(label: Get<unknown>, value: Signal<unknown>, o: Opts) {
  const tap = o.tap;
  const row = el("label", "g-toggle-row", { ...o, tap: undefined });
  const name = live(document.createElement("span"), label);
  const box = document.createElement("input");
  box.type = "checkbox"; box.className = "g-toggle"; box.setAttribute("role", "switch");
  box.addEventListener("change", () => { value.set(box.checked); if (box.checked) tap?.(); });
  effect(() => { box.checked = truthy(value()); });
  row.append(name, box);
  return row;
}
/** A row in a List that goes somewhere: `Account → /account`. */
export function Row(text: Get<unknown>, o: Opts) {
  const e = live(el("div", "g-row-link", o), text);
  e.insertAdjacentHTML("beforeend", `<span class="g-chevron" aria-hidden="true">›</span>`);
  return e;
}
/** A List: each child gets its own row. */
export function List(o: Opts, kids: Node[]) {
  const ul = el("ul", "g-list", o);
  for (const k of kids) {
    if (k instanceof HTMLElement && k.dataset.each !== undefined) { ul.append(k); continue; } // each makes its own rows
    const li = document.createElement("li");
    li.append(k);
    ul.append(li);
  }
  return ul;
}

// ── if and each ──────────────────────────────────────────────
/** `… if condition`: shows its part only while the condition is true. */
export function when(cond: Get<boolean>, build: () => Node[]) {
  const box = document.createElement("span");
  box.style.display = "contents";
  effect(() => {
    const show = cond();
    untrack(() => box.replaceChildren(...(show ? build() : [])));
  });
  return box;
}
/** `List(each app in apps)`: one row per item. A Loader shows while Data loads. */
export function each(source: unknown, items: Get<unknown>, build: (item: Get<unknown>) => Node[], rows: boolean) {
  const box = document.createElement(rows ? "li" : "span");
  box.dataset.each = "";
  box.style.display = "contents";
  effect(() => {
    const status = isData(source) ? { loading: source.loading(), failed: source.failed() } : { loading: false, failed: null };
    const list = items();
    untrack(() => {
      if (status.loading) return box.replaceChildren(Loader(() => "Loading", {}));
      if (status.failed) return box.replaceChildren(Text(() => status.failed, { cls: ["g-gray"] }));
      const arr = Array.isArray(list) ? list : empty(list) ? [] : [list];
      box.replaceChildren(...arr.map((item) => {
        const kids = build(() => item);
        if (!rows) return kids;
        const li = document.createElement("li");
        li.append(...kids);
        return li;
      }).flat());
    });
  });
  return box;
}

// ── Screens and moving between them ──────────────────────────
interface Route { name: string; value?: unknown }
let host: HTMLElement | null = null;
const route = signal<Route>({ name: "" });
let history: Route[] = [];
let screens: Record<string, () => Node> = {};

/** The screen name a path points at: / is the first screen, /app/detail is Detail. */
function screenFor(path: string): string {
  const parts = path.split("/").filter(Boolean);
  const names = Object.keys(screens);
  if (!parts.length) return names.find((n) => n.toLowerCase() === "home") ?? names[0] ?? "";
  const want = parts[parts.length - 1]!.toLowerCase();
  const last = parts[parts.length - 1]!;
  return names.find((n) => n.toLowerCase() === want) ?? last.charAt(0).toUpperCase() + last.slice(1);
}
export function go(path: string, value?: unknown) {
  const next = { name: screenFor(path), value };
  if (next.name === route.peek().name) return;
  history.push(route.peek());
  route.set(next);
}
export function back() { const prev = history.pop(); if (prev) route.set(prev); }
/** The value that came with `→ /detail[app]`. */
export const passed = () => route().value;
export const currentScreen = () => route().name;

export function Nav(position: string, items: { label: string; path: string; line?: number }[], o: Opts) {
  const nav = el("nav", `g-nav${position === "top" ? " g-nav-top" : ""}`, o);
  nav.setAttribute("aria-label", "Main");
  for (const it of items) {
    const a = el("a", "", { line: it.line, tap: () => go(it.path) });
    a.href = "#";
    a.setAttribute("aria-label", it.label);
    a.innerHTML = iconFor(it.label).html;
    effect(() => {
      if (route().name === screenFor(it.path)) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    nav.append(a);
  }
  return nav;
}

function missing(name: string) {
  return Screen({}, [
    Title(() => `There's no ${name} screen yet`, {}),
    Text(() => `Add Screen(${name}) to see it here.`, { cls: ["g-gray"] }),
    Button(() => "Go back", { tap: back, cls: ["g-ghost"] }),
  ]);
}

export interface App { stop(): void; go: typeof go }
/** Start an app inside `target`: show the first screen, and switch when → goes somewhere. */
export function start(target: HTMLElement, app: { screens: Record<string, () => Node>; shared?: () => Node[]; first?: string }): App {
  host = target;
  screens = app.screens;
  history = [];
  return root((stopAll) => {
    const slot = document.createElement("div");
    slot.style.display = "contents";
    target.replaceChildren(slot, ...(app.shared?.() ?? []));
    route.set({ name: app.first ?? screenFor("/") });
    let stopScreen = () => {};
    effect(() => {
      const name = route().name;
      untrack(() => {
        stopScreen();
        root((stop) => {
          stopScreen = stop;
          slot.replaceChildren(screens[name] ? screens[name]!() : missing(name));
        });
      });
    });
    return { stop: () => { stopScreen(); stopAll(); target.replaceChildren(); }, go };
  });
}

// ── Toast and Sheet ──────────────────────────────────────────
export function toast(text: string) {
  const t = el("div", "g-toast g-animate-slide-up");
  t.setAttribute("role", "status");
  t.textContent = text;
  (host ?? document.body).append(t);
  setTimeout(() => t.remove(), 2400);
}
export function sheet(build: () => Node[]) {
  root((stop) => {
    const back = el("div", "g-sheet-backdrop g-animate-fade");
    const s = el("div", "g-sheet g-animate-slide-up");
    s.setAttribute("role", "dialog");
    s.setAttribute("aria-modal", "true");
    s.append(...build());
    back.append(s);
    const close = () => { stop(); back.remove(); };
    back.addEventListener("click", (e) => { if (e.target === back) close(); });
    back.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    (host ?? document.body).append(back);
  });
}
