// ◈ The runtime that Flash's generated code calls. Each function builds real DOM
// once, and signals update just the parts that change.

import { signal, effect, computed, root, untrack, onCleanup, type Signal } from "./signals";
import { installSteps } from "./install";
import { iconFor, icons, brandFor } from "./icons";

export type Get<T> = () => T;
/** What Flash worked out from { } and where the code came from. */
export interface Opts { line?: number; cls?: string[]; style?: Record<string, string>; tap?: () => void; label?: string }

// ── Values ───────────────────────────────────────────────────
const empty = (v: unknown) => v === undefined || v === null || v === "";
/** app.name, safely: missing parts give undefined, never a crash. A list's .count is how many it holds. */
export const at = (v: unknown, path: string[]) =>
  path.reduce<unknown>((o, k) => {
    if (o === null || o === undefined) return undefined;
    if (Array.isArray(o) && k === "count") return o.length;
    const part = (o as Record<string, unknown>)[k];
    return typeof part === "function" ? undefined : part; // place.map on an empty list is JavaScript's own map, not yours
  }, v);
/** Turn a value into text for the screen. Missing values show as nothing. */
export const str = (v: unknown): string => (empty(v) ? "" : Array.isArray(v) ? `${v.length}` : String(v));
/** `a | b`: use b when a is missing (an empty list counts as missing). */
export const or = <T,>(v: T, fallback: () => T): T => (empty(v) || (Array.isArray(v) && !v.length) ? fallback() : v);
/** `is` inside if: numbers compare as numbers, everything else as text. Missing counts as "". */
export function eq(a: unknown, b: unknown) {
  const x = empty(a) ? "" : a, y = empty(b) ? "" : b;
  if (x !== "" && y !== "" && !isNaN(Number(x)) && !isNaN(Number(y))) return Number(x) === Number(y);
  return String(x) === String(y);
}
/** A plain value used as a condition: empty, 0, false and empty lists are "no". */
/** `if app.name has search`: text holds text (any case; empty holds nothing back), a list holds an item. */
export function has(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) return a.some((x) => same(x, b));
  if (empty(b)) return true;
  return str(a).toLowerCase().includes(str(b).toLowerCase());
}
/** Two things are the same app when their id (or url, or name) match. */
function same(x: unknown, y: unknown) {
  if (!x || !y || typeof x !== "object" || typeof y !== "object") return typeof x !== "object" && typeof y !== "object" && eq(x, y);
  for (const k of ["id", "url", "name"]) {
    const a = (x as Record<string, unknown>)[k], b = (y as Record<string, unknown>)[k];
    if (a !== undefined && b !== undefined) return a === b;
  }
  return false;
}
export const truthy = (v: unknown) => !(empty(v) || v === false || v === 0 || v === "false" || (Array.isArray(v) && !v.length));
export function math(op: string, a: unknown, b: unknown) {
  const x = Number(a ?? 0), y = Number(b ?? 0);
  if (op === "+") return typeof a === "string" && isNaN(x) ? str(a) + str(b) : x + y;
  return op === "-" ? x - y : op === "*" ? x * y : y === 0 ? 0 : x / y;
}

/** left is more than 10, left is less than 10 */
export const more = (a: unknown, b: unknown) => Number(empty(a) ? 0 : a) > Number(empty(b) ? 0 : b);
export const less = (a: unknown, b: unknown) => Number(empty(a) ? 0 : a) < Number(empty(b) ? 0 : b);
const figure = (v: unknown) => !empty(v) && typeof v !== "boolean" && !Array.isArray(v) && isFinite(Number(v));
/** {money}: 1250 → 1,250.00 */
export const money = (v: unknown) => (figure(v) ? (Math.round(Number(v) * 100) / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v);
/** {clock}: 1500 seconds → 25:00, and 3661 → 1:01:01 */
export const clock = (v: unknown) => {
  if (!figure(v)) return v;
  const s = Math.max(0, Math.round(Number(v))), two = (n: number) => String(n).padStart(2, "0"), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${h ? `${h}:${two(m)}` : m}:${two(s % 60)}`;
};
/** Random(1, 6): a whole number, both ends included. Random(words), Random("Heads", "Tails"): one of them. */
export function random(...from: unknown[]): unknown {
  if (from.length === 2 && from.every(figure)) {
    const a = Math.ceil(Math.min(Number(from[0]), Number(from[1]))), b = Math.floor(Math.max(Number(from[0]), Number(from[1])));
    return a + Math.floor(Math.random() * (b - a + 1));
  }
  const list = from.length === 1 && Array.isArray(from[0]) ? from[0] : from;
  return list.length ? list[Math.floor(Math.random() * list.length)] : "";
}

// ── The day: today, yesterday ────────────────────────────────
const dayOf = (d: Date) => d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const before = () => { const d = new Date(); d.setDate(d.getDate() - 1); return d; };
let day: Signal<string> | null = null;
const lookAtDay = () => { const now = dayOf(new Date()); if (!day) { day = signal(now); setInterval(() => day!.set(dayOf(new Date())), 1000); if (typeof document === "object") document.addEventListener("visibilitychange", () => day!.set(dayOf(new Date()))); } return day; };
/** "Wednesday, December 23, 2026". It moves on by itself at midnight. */
export const today = () => lookAtDay()();
export const yesterday = () => { lookAtDay()(); return dayOf(before()); };

// ── remember glasses is 0: a value kept on the phone ─────────
/** each day: back to how it started when a new day begins. */
export function remember<T>(name: string, start: () => T, daily = false): Signal<T> {
  const key = `glide-kept-${name}`;
  const disk = () => { try { return typeof localStorage === "object" ? localStorage : undefined; } catch { return undefined; } };
  const first = start();
  const read = (raw: string | null | undefined): T => {
    try {
      const kept = JSON.parse(raw ?? "null") as { is?: T; day?: string } | null;
      if (!kept || !("is" in kept) || Array.isArray(first) !== Array.isArray(kept.is) || (daily && kept.day !== dayOf(new Date()))) return first;
      return kept.is as T;
    } catch { return first; }
  };
  let raw: string | null | undefined;
  try { raw = disk()?.getItem(key); } catch { /* private window */ }
  const s = signal<T>(read(raw)), set = s.set;
  s.set = (v) => { set(v); try { disk()?.setItem(key, JSON.stringify({ is: v, day: dayOf(new Date()) })); } catch { /* full, or a private window: kept until the page closes */ } };
  if (typeof addEventListener === "function") addEventListener("storage", (e) => { if (e.key === key) set(read(e.newValue)); }); // the app open twice
  if (daily) { let was = untrack(today); root(() => effect(() => { const now = today(); if (now !== was) { was = now; untrack(() => set(start())); } })); }
  return s;
}
// Add(notes, …), Change(notes, …), Delete(notes, …): a list in a value
type Row = Record<string, unknown>;
const rowsOf = (list: Signal<unknown>) => (Array.isArray(list.peek()) ? list.peek() as Row[] : []);
const newId = () => (typeof crypto === "object" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const addTo = (list: Signal<any>, row: Row, first = false) => { const r = { ...row, id: newId() }; list.set(first ? [r, ...rowsOf(list)] : [...rowsOf(list), r]); };
export const changeIn = (list: Signal<any>, id: unknown, now: Row) => list.set(rowsOf(list).map((r) => (r.id === id ? { ...r, ...now } : r)));
export const changeEach = (list: Signal<any>, fits: (r: Get<Row>) => boolean, now: (r: Get<Row>) => Row) => { let some = false; const next = rowsOf(list).map((r) => (fits(() => r) ? (some = true, { ...r, ...now(() => r) }) : r)); if (some) list.set(next); };
export const deleteEach = (list: Signal<any>, fits: (r: Get<Row>) => boolean) => { const was = rowsOf(list), next = was.filter((r) => !fits(() => r)); if (next.length !== was.length) list.set(next); };
/** Find(each spot in path if …): the first one that fits, or nothing. */
export const find = (list: unknown[]) => list[0] ?? "";
/** any rock in rocks where …: does at least one fit? */
export const any = (list: unknown, fits: (r: Get<unknown>) => boolean) => Array.isArray(list) && list.some((r) => fits(() => r));
export const deleteFrom = (list: Signal<any>, id: unknown, like?: Row) => list.set(rowsOf(list).filter((r) => (like ? !Object.entries(like).every(([k, v]) => eq(r[k], v)) : r.id !== id)));

/** Image("rock.svg", x: 3, y: 5, size: 2) in a Card {board: 9}: stands on a square, counted from the top left, and slides when it moves. */
export function place(e: HTMLElement, x: Get<unknown>, y: Get<unknown>, size: Get<unknown>) {
  e.classList.add("g-placed");
  effect(() => { for (const [k, v] of [["--x", x()], ["--y", y()], ["--size", size()]] as const) e.style.setProperty(k, String(Number(v) || 0)); });
  return e;
}
/** Swipe(left) → …: a finger across the screen, or the arrow key. */
export function Swipe(way: string, doIt: () => void) {
  const spot = document.createComment("swipe");
  let from: { x: number; y: number } | null = null;
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
  const down = (e: PointerEvent) => { from = typing(e.target) ? null : { x: e.clientX, y: e.clientY }; };
  const move = (e: PointerEvent) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    from = { x: e.clientX, y: e.clientY }; // keep the finger down and turn again
    if ((Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down") === way) untrack(doIt);
  };
  const up = () => { from = null; };
  const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === `arrow${way}` && !typing(e.target)) { e.preventDefault(); untrack(doIt); } };
  const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, keydown: key } as unknown as Record<string, EventListener>;
  for (const [k, f] of Object.entries(on)) document.addEventListener(k, f);
  onCleanup(() => { for (const [k, f] of Object.entries(on)) document.removeEventListener(k, f); });
  return spot;
}

// ── Every("1 second") → … ────────────────────────────────────
/** Does something again and again while it's on the screen. A second or more catches up after the app was hidden; anything quicker (a game) waits. */
export function Every(gap: Get<unknown>, doIt: () => void) {
  const spot = document.createComment("every");
  effect(() => {
    const said = gap(), wait = Math.max(50, typeof said === "string" && isNaN(Number(said)) ? waitFor(said) ?? 1000 : Number(said) * 1000 || 1000);
    let last = Date.now(), going = true;
    const tick = () => {
      const now = Date.now();
      let times = Math.floor((now - last + 4) / wait);
      if (wait < 1000) { if (times > 0) { last = now; times = typeof document === "object" && document.hidden ? 0 : 1; } }
      else last += times * wait;
      for (let n = Math.min(times, 86_400); n > 0 && going; n--) untrack(doIt);
    };
    const t = setInterval(tick, wait < 1000 ? wait : 250);
    const back = () => { if (!document.hidden) { if (wait < 1000) last = Date.now(); else tick(); } };
    document.addEventListener("visibilitychange", back);
    onCleanup(() => { going = false; clearInterval(t); document.removeEventListener("visibilitychange", back); });
  });
  return spot;
}

// ── Data from the internet ───────────────────────────────────
export interface DataSignal<T = unknown> extends Get<T | undefined> { loading: Get<boolean>; failed: Get<string | null> }
/** A failed request: its status and what the server said, so Glide can explain it in plain words. */
export class Refused extends Error { constructor(public status: number, public body: unknown = null) { super(`${status}`); } }
let fetcher: (url: string, init?: RequestInit) => Promise<unknown> = async (url, init) => {
  const r = await fetch(url, init);
  const text = await r.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!r.ok) throw new Refused(r.status, body);
  return body;
};
/** Sandbox (and tests) can pretend to be the internet. */
export function setFetch(fn: (url: string, init?: RequestInit) => Promise<unknown>) { fetcher = fn; }

/** Reading a table that hasn't arrived yet makes an `if` unsure, so its part waits rather than show the wrong thing. */
let unsure = 0;
const reader = <T,>(value: Get<T | undefined>, loading: Get<boolean>) => () => { const v = value(); if (v === undefined && loading()) unsure++; return v; };
function load<T>(url: string, init: RequestInit | undefined, problem: string, pick: (v: unknown) => unknown = (v) => v): DataSignal<T> {
  const value = signal<T | undefined>(undefined), loading = signal(true), failed = signal<string | null>(null);
  fetcher(url, init).then((v) => { value.set(pick(v) as T); loading.set(false); },
    () => { failed.set(problem); loading.set(false); });
  return Object.assign(reader(value, loading), { loading: () => loading(), failed: () => failed() });
}

// The page first: a list is asked for when something on the page uses it. Once the page has what it needs, the other
// lists follow (so the next screen is quick, and works offline), and then anything given to whenReady.
const later = new Set<() => void>();
let busy = 0, turn: ReturnType<typeof setTimeout> | undefined, since = 0;
/** The longest the rest waits for a slow page, and how long the page must have been quiet. */
export const patience = { most: 10_000, quiet: 500 };
function theRest() {
  if (turn || !later.size) return;
  since ||= Date.now();
  const look = () => {
    turn = undefined;
    const opening = typeof document === "object" && document.readyState !== "complete";
    if ((busy || opening) && Date.now() - since < patience.most) { turn = setTimeout(look, patience.quiet); return; }
    since = 0;
    for (const go of [...later]) { later.delete(go); go(); }
  };
  turn = setTimeout(look, patience.quiet);
}
/** Do something once the page has everything it needs, like saving the app for offline use. */
export function whenReady(fn: () => void) { later.add(fn); theRest(); }
function whenUsed<T>(make: () => DataSignal<T>): DataSignal<T> {
  let real: DataSignal<T> | undefined;
  const go = () => {
    if (real) return real;
    later.delete(go);
    // On its own, so it keeps going when the screen that asked first is closed.
    return root(() => {
      const mine = real = make();
      let waiting = true;
      busy++;
      effect(() => { if (!mine.loading() && waiting) { waiting = false; busy--; } });
      return mine;
    });
  };
  later.add(go);
  theRest();
  return Object.assign(() => go()(), { loading: () => go().loading(), failed: () => go().failed() });
}
export function data<T = unknown>(url: string): DataSignal<T> {
  return whenUsed(() => readData<T>(url));
}
function readData<T>(url: string): DataSignal<T> {
  return load<T>(url, undefined, `I couldn't load ${url}. Check the address, or your connection.`);
}

/** How Data("apps", …) reads a table. where: a yes/no column. sort: a column, smallest first, or newest/highest first. one: just the first row. first: 3, just the first three.
 *  by: a column whose value names each row, so Data("words", by: key) gives words.hello for the row whose key is hello. */
export interface TableAsk { where?: string; sort?: string; desc?: boolean; one?: boolean; by?: string; first?: string }
/** The rows as they come, or just the first, or named by a column. */
const shaped = (v: unknown, ask: TableAsk) => {
  if (ask.one) return Array.isArray(v) ? v[0] : v;
  if (ask.by && Array.isArray(v)) return Object.fromEntries(v.map((r) => [String((r as Record<string, unknown>)?.[ask.by!] ?? ""), r]));
  return v;
};
/** Data("apps") with supabase: and supabaseKey: set: the rows of that Supabase table, through its Data API. */
export function table<T = unknown>(base: string, key: string, name: string, ask: TableAsk = {}): DataSignal<T> {
  return whenUsed(() => readTable<T>(base, key, name, ask));
}
function readTable<T>(base: string, key: string, name: string, ask: TableAsk): DataSignal<T> {
  const q = new URLSearchParams({ select: "*" });
  if (ask.where) q.set(ask.where, "is.true");
  if (ask.sort) q.set("order", `${ask.sort}.${ask.desc ? "desc" : "asc"}.nullslast`);
  if (ask.one) q.set("limit", "1");
  else if (ask.first) q.set("limit", ask.first); // first: 3, the first three rows
  const url = `${rest(base)}/rest/v1/${encodeURIComponent(name)}?${q}`;
  const mineQ = new URLSearchParams({ ...(ask.where ? { [ask.where]: "true" } : {}), ...(ask.sort ? { sort: ask.sort, order: ask.desc ? "desc" : "asc" } : {}), ...(ask.one || ask.first ? { first: ask.first ?? "1" } : {}) }).toString();
  const value = signal<T | undefined>(undefined), loading = signal(true), failed = signal<string | null>(null);
  let asked = 0, who: string | undefined;
  // Read again when someone signs in or out (the table's rules may show them different rows), and after Add(…).
  effect(() => {
    const them = sessionUser(); changes();
    const mine = ++asked;
    untrack(() => {
      if (them !== who) { who = them; value.set(undefined); } // someone else now: forget what the last person could see
      loading.set(true);
      const attempt = (tries: number) => {
        let token: string | undefined;
        ticket(base, key).then((t) => { token = t; if (!key) return toServer(base, "GET", `${encodeURIComponent(name)}${mineQ ? `?${mineQ}` : ""}`, undefined, t).then((v) => fromServer(v, name, ask)); return fetcher(url, { headers: { apikey: key, Accept: "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) } }); }).then(
          (v) => { if (mine !== asked) return; value.set(shaped(v, ask) as T); failed.set(null); loading.set(false); freshRows(v); },
          (e) => {
            if (mine !== asked) return;
            // A sign-in the server no longer accepts: sign out here and read again, rather than fail the whole screen.
            if (token && e instanceof Refused && e.status === 401) return holdSession(null);
            // The connection dropped for a moment (not the server saying no): try again shortly, so one blip doesn't stick.
            if (!(e instanceof Refused) && tries < retryWaits.length) { setTimeout(() => { if (mine === asked) attempt(tries + 1); }, retryWaits[tries]); return; }
            failed.set(!key ? itsWords(e) || `I couldn't load ${name}. Check that your server is on and lets this app in, or your connection.` : `I couldn't load the ${name} table. Check that it exists, that people are allowed to read it, or your connection.`); loading.set(false); });
      };
      attempt(0);
    });
  });
  return Object.assign(reader(value, loading), { loading: () => loading(), failed: () => failed() });
}
const changes = signal(0);

// ── A server of your own: server: "https://api.example.com" ──
// The same words, sent as plain requests. Everything below takes an address and a key; with no key, the address is your own server.
//   Data("notes") GET /notes · Add POST /notes · Save PUT /notes · Change PATCH /notes/7 · Delete DELETE /notes/7 · Ask("tidy") POST /tidy
//   sendCode POST /sendCode · signIn POST /signIn, which answers { token, user } · signOut POST /signOut
const toServer = (base: string, method: string, path: string, body?: unknown, token?: string) => fetcher(`${rest(base)}/${path}`, {
  method, credentials: "omit",
  headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
/** Your server's list, put in order here too, so a server that just sends every row works. */
const fromServer = (v: unknown, name: string, ask: TableAsk): unknown => {
  if (ask.one && v && typeof v === "object" && !Array.isArray(v)) return [v];
  if (!Array.isArray(v)) throw new Refused(200, { error: `Your server didn't send a list for ${name}. It should answer with rows, like [{ "id": 1 }].` });
  let rows = v as Record<string, unknown>[];
  if (ask.where) rows = rows.filter((r) => r[ask.where!] === true || r[ask.where!] === 1);
  if (ask.sort) {
    const none = (x: unknown) => x === null || x === undefined, by = ask.sort, way = ask.desc ? -1 : 1;
    rows = [...rows].sort((a, b) => none(a[by]) || none(b[by]) ? Number(none(a[by])) - Number(none(b[by]))
      : way * (typeof a[by] === "number" && typeof b[by] === "number" ? a[by] - b[by] : String(a[by]) < String(b[by]) ? -1 : String(a[by]) > String(b[by]) ? 1 : 0));
  }
  return ask.first ? rows.slice(0, Number(ask.first)) : rows;
};
const itsWords = (e: unknown) => { const w = e instanceof Refused && e.body && typeof e.body === "object" ? (e.body as { error?: unknown }).error : undefined; return typeof w === "string" ? w : ""; };
/** Send something to your server, and say why in plain words if it doesn't work. */
async function tellServer(base: string, method: string, path: string, body: unknown, doing: string): Promise<unknown> {
  const t = await ticket(base, "");
  try {
    const back = await toServer(base, method, path, body, t);
    changes.set(changes.peek() + 1);
    return back;
  } catch (e) {
    const { status } = said(e), words = itsWords(e);
    if (status === 401 && t) { holdSession(null); throw new Error("You've been signed out. Sign in, then try again."); }
    if (words) throw new Error(words);
    if (status === 0) throw new Error(`I couldn't ${doing}. Check your connection and try again.`);
    if (status === 401) throw new Error("Sign in first, then try again.");
    if (status === 403) throw new Error(`You're not allowed to ${doing}.`);
    if (status === 404) throw new Error(method === "PATCH" || method === "DELETE" ? "That isn't there any more." : `Your server has nothing at /${path}.`);
    throw new Error(`I couldn't ${doing}. Try again in a moment.`);
  }
}
const idFor = (id: unknown, doing: string) => { if (id === undefined || id === null || id === "") throw new Error(`I don't know which row to ${doing}. Check the id you gave.`); return encodeURIComponent(String(id)); };
/** How long to wait before reading a table again after the connection dropped: a few tries, further apart each time. */
export const retryWaits = [500, 2000, 6000];
// Back online: read every table again, in case something failed while the connection was down.
if (typeof window !== "undefined") window.addEventListener("online", () => changes.set(changes.peek() + 1));
const rest = (base: string) => base.replace(/\/+$/, "");

// ── Sign-in by email code (Supabase Auth) ────────────────────
// → sendCode[email] emails a 6-digit code; → signIn[code] checks it. The first time, that makes the account.
// The session is kept on the phone, so people stay signed in. Glide never sees or stores a password.
interface Session { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string }; at?: string } // at: your own server's address, so a sign-in only ever goes back where it came from
const SESSION = "glide-session";
const keptSession = (): Session | null => {
  try { const v = JSON.parse(keep?.getItem(SESSION) ?? "null"); return v && typeof v.access_token === "string" ? v : null; } catch { return null; }
};
const session = signal<Session | null>(null);
/** Who is signed in, by id: changes only when the person does, not when their sign-in is renewed. */
const sessionUser = computed(() => session()?.user.id);
const holdSession = (s: Session | null) => {
  session.set(s);
  try { s ? keep?.setItem(SESSION, JSON.stringify(s)) : keep?.removeItem(SESSION); } catch { /* private mode: signed in until the page closes */ }
};
/** signedIn: true once someone has signed in with their code. */
export const signedIn = () => !!session();
/** me: who is signed in: me.email, me.id. */
export const me = () => { const u = session()?.user; return u ? { id: u.id, email: u.email ?? "" } : undefined; };
let codeFor = ""; // the email the last code went to
const said = (e: unknown) => {
  const b = (e instanceof Refused ? e.body : null) as { error_code?: string; code?: string; msg?: string; message?: string } | null;
  return { status: e instanceof Refused ? e.status : 0, code: String(b?.error_code ?? b?.code ?? ""), text: String(b?.msg ?? b?.message ?? "") };
};
const auth = (base: string, key: string, path: string, body: unknown, token?: string) =>
  fetcher(`${rest(base)}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export async function sendCode(base: string, key: string, email: unknown) {
  const to = str(email).trim().toLowerCase();
  if (!looksLikeEmail(to)) throw new Error("That doesn't look like an email address. Check it and try again.");
  // The email's link (if it has one) brings people back to this page, signed in.
  const back = typeof location === "object" && /^https?:/.test(location.protocol) ? `?redirect_to=${encodeURIComponent(location.origin + location.pathname)}` : "";
  if (!key) { await tellServer(base, "POST", "sendCode", { email: to }, "send a code"); codeFor = to; return; }
  try { await auth(base, key, `otp${back}`, { email: to, create_user: true }); }
  catch (e) {
    const { status, code } = said(e);
    if (status === 429 || /rate_limit/.test(code)) throw new Error("Too many codes were sent just now. Wait a minute, then try again.");
    if (status === 0) throw new Error("I couldn't send the code. Check your connection and try again.");
    throw new Error("I couldn't send a code to that email. Check it and try again.");
  }
  codeFor = to;
  try { keep?.setItem(ASKED, JSON.stringify({ to: to.toLowerCase(), at: Date.now() })); } catch { /* private window */ }
}
/** The email this device last asked to sign in with. A sign-in link for that email signs in; any other link asks first. */
const ASKED = "glide-asked";
function askedFor(email: string): boolean {
  try {
    const a = JSON.parse(keep?.getItem(ASKED) ?? "null") as { to?: unknown; at?: unknown } | null;
    const same = !!email && a?.to === email.toLowerCase() && Date.now() - Number(a.at) < 86_400_000;
    if (same) keep?.removeItem(ASKED);
    return same;
  } catch { return false; }
}

export async function signIn(base: string, key: string, code: unknown) {
  const token = str(code).replace(/\s+/g, "");
  if (!codeFor) throw new Error("Ask for a code first: type your email and tap to get one.");
  if (!(key ? /^\d{6,10}$/ : /^\w{4,12}$/).test(token)) throw new Error("The code is the number in the email. Type it as it is.");
  let s: Session;
  if (!key) {
    let got: { token?: unknown; user?: { id?: unknown; email?: unknown } } | null;
    try { got = await toServer(base, "POST", "signIn", { email: codeFor, code: token }) as typeof got; }
    catch (e) {
      if (itsWords(e)) throw new Error(itsWords(e));
      throw new Error(said(e).status === 0 ? "I couldn't check the code. Check your connection and try again." : "That code didn't work. It may have expired. Ask for a new one.");
    }
    if (typeof got?.token !== "string" || !got.token) throw new Error("Your server didn't send a token, so nobody is signed in. signIn should answer { \"token\": \"…\" }.");
    return holdSession({ access_token: got.token, refresh_token: "", expires_at: 1e11, at: rest(base), user: { id: str(got.user?.id ?? codeFor), email: str(got.user?.email ?? codeFor) } });
  }
  try { s = await auth(base, key, "verify", { type: "email", email: codeFor, token }) as Session; }
  catch (e) {
    const { status } = said(e);
    if (status === 0) throw new Error("I couldn't check the code. Check your connection and try again.");
    throw new Error("That code didn't work. It may have expired. Ask for a new one.");
  }
  holdSession({ ...s, expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + 3600 });
}

/** Opened from the sign-in link in the email: Supabase puts the sign-in after # in the address. Take it, and tidy the address. */
function arrived(base: string, key: string) {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!hash.has("access_token") && !hash.has("error_code")) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  if (hash.has("error_code")) {
    setTimeout(() => toast(hash.get("error_code") === "otp_expired" ? "That sign-in link has run out. Ask for a new one." : "That sign-in link didn't work. Ask for a new one."));
    return;
  }
  const access_token = hash.get("access_token")!;
  const expires_at = Number(hash.get("expires_at")) || Math.floor(Date.now() / 1000) + (Number(hash.get("expires_in")) || 3600);
  // Whose link is it? Someone else could have sent it, so nobody is signed in, or swapped, before that's known.
  fetcher(`${rest(base)}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${access_token}` } })
    .then((u) => {
      const user = u as Session["user"], email = str(user?.email);
      if (!askedFor(email) && !confirm(`Sign in as ${email || "someone new"}? Say no if you didn't ask for this.`)) return;
      holdSession({ access_token, refresh_token: hash.get("refresh_token") ?? "", expires_at, user });
    }, () => toast("That sign-in link didn't work. Ask for a new one."));
}

export async function signOut(base: string, key: string) {
  const s = session.peek();
  holdSession(null);
  if (!key) { if (s && s.at === rest(base)) toServer(base, "POST", "signOut", {}, s.access_token).catch(() => { /* signed out here either way */ }); return; }
  if (s) auth(base, key, "logout", {}, s.access_token).catch(() => { /* signed out here either way */ });
}

/** A fresh sign-in token, renewed when the old one has run out.
 *  Everything asking at once shares one renewal: each refresh token works once, so a second renewal would sign people out. */
let renewing: Promise<string | undefined> | null = null;
async function ticket(base: string, key: string): Promise<string | undefined> {
  const s = session.peek();
  if (!s) return undefined;
  if (s.at !== (key ? undefined : rest(base))) { holdSession(null); return undefined; } // the app's data moved: a sign-in from the old place never goes to the new one
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  renewing ??= (async () => {
    try {
      const next = await auth(base, key, "token?grant_type=refresh_token", { refresh_token: s.refresh_token }) as Session;
      holdSession(next);
      return next.access_token;
    } catch { holdSession(null); return undefined; }
    finally { renewing = null; }
  })();
  return renewing;
}

// ── → Add("table", column: value): a new row. → Save(…): the same, or changes the row already there with that key ──
export async function addRow(base: string, key: string, name: string, row: Record<string, unknown>, save = false) {
  if (!key) { await tellServer(base, save ? "PUT" : "POST", encodeURIComponent(name), row, "send that"); return; }
  const t = await ticket(base, key);
  try {
    await fetcher(`${rest(base)}/rest/v1/${encodeURIComponent(name)}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${t ?? key}`, "Content-Type": "application/json", Prefer: save ? "resolution=merge-duplicates,return=minimal" : "return=minimal" },
      body: JSON.stringify(row),
    });
  } catch (e) {
    const { status, code, text } = said(e);
    if (status === 0) throw new Error("I couldn't send that. Check your connection and try again.");
    if (code === "P0001" && text) throw new Error(text); // the table's own rule explains itself (raise exception '…')
    if ((status === 401 || status === 403 || code === "42501") && !t) throw new Error("Sign in first, then try again.");
    if (status === 401 || status === 403 || code === "42501") throw new Error(`The ${name} table doesn't let you ${save ? "save" : "add"} to it. Its rules in Supabase decide who can.`);
    if (code === "23514" || code === "23502" || code === "22P02") throw new Error("Something here doesn't fit what's allowed. Check each part and try again.");
    if (code === "23505") throw new Error("This is already there.");
    throw new Error("I couldn't send that. Try again in a moment.");
  }
  changes.set(changes.peek() + 1);
}
// ── → Change("table", row.id, column: value) and → Delete("table", row.id): the one row with that id ──
export async function changeRow(base: string, key: string, name: string, id: unknown, row: Record<string, unknown>) {
  if (!key) { await tellServer(base, "PATCH", `${encodeURIComponent(name)}/${idFor(id, "change")}`, row, "change that"); return; }
  await oneRow(base, key, name, id, "PATCH", row);
}
export async function deleteRow(base: string, key: string, name: string, id: unknown) {
  if (!key) { await tellServer(base, "DELETE", `${encodeURIComponent(name)}/${idFor(id, "delete")}`, undefined, "delete that"); return; }
  await oneRow(base, key, name, id, "DELETE");
}
async function oneRow(base: string, key: string, name: string, id: unknown, method: "PATCH" | "DELETE", row?: Record<string, unknown>) {
  const doing = method === "PATCH" ? "change" : "delete";
  if (id === undefined || id === null || id === "") throw new Error(`I don't know which row to ${doing}. Check the id you gave.`);
  const t = await ticket(base, key);
  let back: unknown;
  try {
    back = await fetcher(`${rest(base)}/rest/v1/${encodeURIComponent(name)}?id=eq.${encodeURIComponent(String(id))}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${t ?? key}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: row ? JSON.stringify(row) : undefined,
    });
  } catch (e) {
    const { status, code, text } = said(e);
    if (status === 0) throw new Error(`I couldn't ${doing} that. Check your connection and try again.`);
    if (code === "P0001" && text) throw new Error(text); // the table's own rule explains itself (raise exception '…')
    if ((status === 401 || status === 403 || code === "42501") && !t) throw new Error("Sign in first, then try again.");
    if (status === 401 || status === 403 || code === "42501") throw new Error(`The ${name} table doesn't let you ${doing} that. Its rules in Supabase decide who can.`);
    if (code === "23514" || code === "23502" || code === "22P02") throw new Error("Something here doesn't fit what's allowed. Check each part and try again.");
    if (code === "23503") throw new Error("Other things still point to this, so it can't go yet.");
    throw new Error(`I couldn't ${doing} that. Try again in a moment.`);
  }
  // The table's rules hide rows you can't touch, so nothing coming back means it wasn't yours (or is already gone).
  if (Array.isArray(back) && !back.length) throw new Error(`That isn't there any more, or it isn't yours to ${doing}.`);
  changes.set(changes.peek() + 1);
}
// ── → site is Ask("read-manifest", link: link): one of your Supabase functions ──
/** Sends the named values to the function and gives back its answer. A function can explain a failure
 *  by answering { "error": "plain words" }, which becomes the Toast. */
export async function ask(base: string, key: string, name: string, body: Record<string, unknown>): Promise<unknown> {
  if (!key) return tellServer(base, "POST", encodeURIComponent(name), body, "do that");
  const t = await ticket(base, key);
  try {
    const back = await fetcher(`${rest(base)}/functions/v1/${encodeURIComponent(name)}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${t ?? key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    changes.set(changes.peek() + 1); // a function may have changed your tables, so they're read again
    return back;
  } catch (e) {
    const { status } = said(e);
    const words = e instanceof Refused && e.body && typeof e.body === "object" ? (e.body as { error?: unknown }).error : undefined;
    if (typeof words === "string" && words) throw new Error(words);
    if (status === 0) throw new Error("I couldn't reach that. Check your connection and try again.");
    if ((status === 401 || status === 403) && !t) throw new Error("Sign in first, then try again.");
    if (status === 404) throw new Error(`I can't find the ${name} function. Check its name in Supabase.`);
    throw new Error("That didn't work. Try again in a moment.");
  }
}
// ── Upload(logo, to: "pictures"): a file, sent to Supabase Storage ──
/** Sends one file into the bucket, in a folder named after the signed-in person, and gives back its public web address. */
export async function sendFile(base: string, key: string, bucket: string, file: File, video = false): Promise<string> {
  const kind = video ? "video" : "image";
  if (!file.type.startsWith(`${kind}/`)) throw new Error(video ? "Pick a video (MP4, WebM or MOV)." : "Pick a picture (PNG, JPG or WebP).");
  if (file.size > 50 * 1024 * 1024) throw new Error("That file is over 50 MB. Try a smaller or shorter one.");
  const t = await ticket(base, key), who = session.peek()?.user.id;
  if (!t || !who) throw new Error("Sign in first, then add files.");
  const end = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || kind;
  const path = `${who}/${crypto.randomUUID()}.${end}`;
  try {
    await fetcher(`${rest(base)}/storage/v1/object/${encodeURIComponent(bucket)}/${path}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${t}`, "Content-Type": file.type, "x-upsert": "false" },
      body: file,
    });
  } catch (e) {
    const { status } = said(e);
    const b = (e instanceof Refused && e.body && typeof e.body === "object" ? e.body : {}) as { statusCode?: string; error?: string; message?: string };
    const why = `${b.statusCode ?? ""} ${b.error ?? ""} ${b.message ?? ""}`.toLowerCase();
    if (status === 0) throw new Error("I couldn't send that file. Check your connection and try again.");
    if (status === 413 || why.includes("413") || why.includes("too large") || why.includes("maximum allowed size")) throw new Error("That file is too big for this place. Try a smaller one.");
    if (status === 415 || why.includes("mime")) throw new Error("This place doesn't take that kind of file.");
    if (why.includes("bucket not found") || status === 404) throw new Error(`I can't find the ${bucket} bucket. Check its name in Supabase Storage.`);
    if (status === 401 || status === 403 || why.includes("row-level security") || why.includes("unauthorized")) throw new Error(`The ${bucket} bucket doesn't let you add files. Its rules in Supabase decide who can.`);
    throw new Error("I couldn't send that file. Try again in a moment.");
  }
  return `${rest(base)}/storage/v1/object/public/${encodeURIComponent(bucket)}/${path}`;
}
/** They closed a plugin without an answer (put the camera away, say): the rest of the chain is quietly left out. */
const STOPPED = Symbol("stopped");
/** Run an action that waits (sending, signing in). If it fails, say why in a Toast, unless the app says what to do with catch:. */
export function attempt(work: () => Promise<void>, failed?: (e: unknown) => void) {
  work().catch((e) => e === STOPPED ? undefined : (failed ? failed(e) : toast(e instanceof Error && !(e instanceof Refused) ? e.message : "Something went wrong. Try again.")));
}
const isData = (v: unknown): v is DataSignal => typeof v === "function" && "loading" in v;

// ── Building DOM ─────────────────────────────────────────────
let tapped: HTMLElement | null = null; // the last thing tapped: install[app] flies its icon from there
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, o: Opts = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = [cls, ...(o.cls ?? [])].filter(Boolean).join(" ");
  for (const [k, v] of Object.entries(o.style ?? {})) e.style.setProperty(k, v);
  if (o.line) e.dataset.line = String(o.line);
  if (o.tap) {
    const tap = o.tap;
    // typing in a box, or using a switch, inside a tappable part never counts as tapping the part
    const ownControl = (ev: Event) => ev.target !== e && ev.target instanceof Element && !!ev.target.closest("input, textarea, select, label, [contenteditable]");
    e.addEventListener("click", (ev) => { if (ownControl(ev)) return; ev.stopPropagation(); if (tag === "a") { if (elsewhere(ev, e)) return; ev.preventDefault(); } tapped = e; tap(); });
    if (tag !== "button" && tag !== "a") {
      e.tabIndex = 0;
      e.setAttribute("role", "button");
      e.classList.add("g-tappable");
      e.addEventListener("keydown", (ev) => { if (ev.target !== e) return; if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tap(); } });
    }
  }
  if (e.classList.contains("g-tilt")) tilt(e);
  if (e.classList.contains("g-on-scroll")) whenSeen(e);
  return e;
}

// ── Motion (all of it follows the phone's "reduce motion" setting) ──
const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** {tilt}: lean toward the finger or mouse. */
function tilt(e: HTMLElement) {
  e.addEventListener("pointermove", (ev) => {
    if (calm()) return;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
    e.style.setProperty("--g-ry", `${(x * 14).toFixed(2)}deg`);
    e.style.setProperty("--g-rx", `${(-y * 12).toFixed(2)}deg`);
  });
  e.addEventListener("pointerleave", () => { e.style.removeProperty("--g-rx"); e.style.removeProperty("--g-ry"); });
}
/** {animate: fade, on: scroll}: wait until it scrolls into view, then play. */
let seen: IntersectionObserver | null = null;
function whenSeen(e: HTMLElement) {
  if (typeof IntersectionObserver !== "function") { e.classList.add("g-in"); return; }
  seen ??= new IntersectionObserver((all) => {
    for (const x of all) if (x.isIntersecting) { x.target.classList.add("g-in"); seen!.unobserve(x.target); }
  }, { threshold: 0.15 });
  seen.observe(e);
}
/** Card {flip}: tap to turn it over. The first Card inside is the front, the second the back. */
export function Flip(o: Opts, kids: Node[]) {
  const tap = o.tap;
  const box = el("div", "g-flip", { ...o, tap: () => { turn(); tap?.(); } });
  box.setAttribute("aria-pressed", "false");
  box.setAttribute("aria-roledescription", "card you can turn over");
  const inner = document.createElement("div");
  inner.className = "g-flip-inner";
  const front = kids[0] ?? Card({}, []), backSide = kids.length > 1 ? kids[1]! : Card({}, []);
  const extra = kids.slice(2);
  if (backSide instanceof HTMLElement) backSide.append(...extra);
  inner.append(front, backSide);
  box.append(inner);
  const faces = [front, backSide].filter((f): f is HTMLElement => f instanceof HTMLElement);
  const show = (turned: boolean) => {
    box.classList.toggle("g-flipped", turned);
    box.setAttribute("aria-pressed", String(turned));
    faces.forEach((f, i) => { f.inert = (i === 1) !== turned; f.setAttribute("aria-hidden", String((i === 1) !== turned)); });
  };
  let turned = false;
  const turn = () => show((turned = !turned));
  show(false);
  return box;
}
/** Text that keeps itself up to date. */
function live(e: HTMLElement, text: Get<unknown>) {
  const t = document.createTextNode("");
  effect(() => { t.data = str(text()); });
  e.append(t);
  return e;
}
const add = (e: HTMLElement, kids: Node[]) => { e.append(...kids); return e; };
/** A Link or Button whose words are just a network's name (Instagram, GitHub, X…) shows that network's logo.
 *  The words stay its name for screen readers and its tooltip. */
function brandLogo(e: HTMLElement, text: Get<unknown>) {
  const logo = document.createElement("span");
  logo.className = "g-brand-logo";
  e.prepend(logo);
  effect(() => {
    const t = str(text()).trim(), svg = brandFor(t);
    e.classList.toggle("g-brand", !!svg);
    logo.innerHTML = svg ?? "";
    if (svg) { e.setAttribute("aria-label", t); e.title = t; } else if (e.title) { e.removeAttribute("title"); }
  });
}

export const Screen = (o: Opts, kids: Node[]) => reveal(add(el("div", "g-screen", o), kids));
/** layout: site and motion: lively: each part of a page glides up into place as it scrolls into view (nothing to write; calm phones skip it). */
let revealer: IntersectionObserver | null = null;
function reveal(screen: HTMLElement) {
  if (typeof document === "undefined" || (document.documentElement.dataset.layout !== "site" && document.documentElement.dataset.motion !== "lively") || typeof IntersectionObserver === "undefined" || calm()) return screen;
  revealer ??= new IntersectionObserver((all) => {
    for (const x of all) if (x.isIntersecting) { x.target.classList.add("g-shown"); revealer!.unobserve(x.target); }
  }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
  const parts: HTMLElement[] = [];
  for (const part of Array.from(screen.children)) {
    if (!(part instanceof HTMLElement) || part.classList.contains("g-on-scroll")) continue;
    part.classList.add("g-reveal");
    parts.push(part);
    revealer.observe(part);
  }
  // What's already in view when the page opens shows at once; only what scrolls in later glides up.
  let tries = 0;
  const inView = () => {
    if (!screen.isConnected) { if (++tries < 120) requestAnimationFrame(inView); return; }
    for (const p of parts) {
      const r = p.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) { p.classList.add("g-shown", "g-now"); revealer!.unobserve(p); }
    }
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(inView);
  return screen;
}
// Card {side} on a phone: its menu waits off the left edge. A slim bar at the top of the page says Menu and names the page
// you're on (the menu's colored part); tapping it slides the menu in. Picking a page, tapping outside, swiping left or
// Escape puts it away; opening a group of pages in it doesn't. On a wide window the bar is hidden and the menu stays beside the page.
function sideMenu(side: HTMLElement) {
  const menu = side.firstElementChild;
  if (!(menu instanceof HTMLElement) || !menu.classList.contains("g-card")) return;
  const button = (cls: string, icon: string, says: string) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = cls; b.innerHTML = icon;
    const word = document.createElement("b"); word.textContent = says;
    b.append(word);
    return b;
  };
  // A menu that starts with a word, like Text("Show"), is a short list to pick from: the bar says that word and the list opens under it.
  const head = menu.firstElementChild;
  const word = head?.matches(".g-text, .g-title") ? head.textContent!.trim() : "";
  if (word) side.classList.add("g-side-pick");
  const says = word || "Menu";
  const bar = button("g-side-open", word ? "" : icons.menu!, says);
  const here = document.createElement("span");
  bar.append(here);
  bar.setAttribute("aria-expanded", "false");
  const shut = button("g-side-close", "", says);
  shut.setAttribute("aria-label", word ? "Close the list" : "Close the menu");
  const chosen = () => menu.querySelector<HTMLElement>(".g-tinted");
  const isOpen = () => menu.classList.contains("g-side-on");
  let now = ""; // the page the bar names
  let leaving: ReturnType<typeof setTimeout> | undefined;
  const outside = (ev: Event) => {
    if (!side.isConnected) return document.removeEventListener("click", outside, true);
    if (menu.contains(ev.target as Node)) return;
    ev.preventDefault(); ev.stopPropagation(); // the tap only closes the menu; it doesn't press what's under it
    close();
  };
  const open = () => {
    clearTimeout(leaving);
    menu.classList.remove("g-side-off");
    if (word) {
      const r = bar.getBoundingClientRect();
      for (const [k, v] of [["top", r.bottom + 8], ["left", r.left], ["width", r.width]] as const) menu.style.setProperty(`--g-pick-${k}`, `${v}px`);
    }
    menu.classList.add("g-side-on");
    // the top layer puts it over the app's own bars, whatever they are
    if (menu.showPopover) { menu.setAttribute("popover", "manual"); try { menu.showPopover(); } catch { /* already showing */ } }
    bar.setAttribute("aria-expanded", "true");
    const c = chosen();
    if (c) menu.scrollTop += c.getBoundingClientRect().top - menu.getBoundingClientRect().top - menu.clientHeight / 2;
    shut.focus({ preventScroll: true });
    document.addEventListener("click", outside, true);
  };
  const close = () => {
    if (!isOpen()) return;
    document.removeEventListener("click", outside, true);
    menu.classList.replace("g-side-on", "g-side-off"); // slides out, then goes
    bar.setAttribute("aria-expanded", "false");
    bar.focus({ preventScroll: true });
    leaving = setTimeout(() => { menu.classList.remove("g-side-off"); menu.removeAttribute("popover"); }, 200);
  };
  bar.addEventListener("click", (ev) => { ev.stopPropagation(); open(); });
  shut.addEventListener("click", close);
  menu.addEventListener("click", (ev) => { // before the tap redraws the list
    const tapped = (ev.target as Element).closest?.(".g-tappable, .g-link, .g-button");
    if (!tapped || tapped === shut) return;
    if (!tapped.matches(".g-tappable")) return close();
    const page = now, lines = menu.textContent;
    // A group's name only shows or hides lines in the menu, so the menu stays. Anything else was a pick.
    setTimeout(() => { const to = chosen()?.textContent?.trim(); if ((to && to !== page) || menu.textContent === lines) close(); });
  }, true);
  menu.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(); });
  menu.addEventListener("focusout", (ev) => { const to = ev.relatedTarget as Node | null; if (isOpen() && to && !menu.contains(to)) shut.focus(); });
  let x = 0, y = 0;
  menu.addEventListener("touchstart", (ev) => { x = ev.touches[0]!.clientX; y = ev.touches[0]!.clientY; }, { passive: true });
  menu.addEventListener("touchend", (ev) => { const t = ev.changedTouches[0]!; if (t.clientX - x < -60 && Math.abs(t.clientY - y) < 50) close(); }, { passive: true });
  menu.prepend(shut);
  menu.after(bar);
  const name = () => {
    const page = chosen()?.textContent?.trim();
    if (!page || page === now) return; // a search can hide the chosen one: keep its name
    const moved = now !== "";
    now = here.textContent = page;
    bar.setAttribute("aria-label", word ? `${word}: ${page}` : `Menu. You're on ${page}`);
    // a new page starts at its top, even when it was picked from the foot of the last one
    if (moved && side.getBoundingClientRect().top < (parseFloat(getComputedStyle(side).scrollMarginTop) || 0)) side.scrollIntoView?.({ block: "start", behavior: "instant" as ScrollBehavior });
  };
  name();
  if (typeof MutationObserver !== "undefined") new MutationObserver(name).observe(menu, { childList: true, subtree: true, characterData: true });
}
export function Card(o: Opts, kids: Node[]) {
  const e = el("div", "g-card", o);
  if (e.classList.contains("g-copy")) queueMicrotask(() => e.append(copyButton(e)));
  if (e.classList.contains("g-code")) {
    // Card {code}: each Text is a line of Glide, numbered and colored. Text("") is a blank line.
    e.setAttribute("role", "figure");
    add(e, kids);
    // lines with `if` come and go: color each one as it arrives
    const paint = () => { for (const t of e.querySelectorAll<HTMLElement>(".g-text")) if (!t.querySelector(".g-code-line")) colorGlide(t); };
    paint();
    if (typeof MutationObserver !== "undefined") new MutationObserver(paint).observe(e, { childList: true, subtree: true });
    return e;
  }
  if (e.classList.contains("g-side")) { add(e, kids); sideMenu(e); return e; }
  if (!e.classList.contains("g-across")) return add(e, kids);
  // Card {row}: side by side. Titles and Texts (and Stars after them) next to each other stack into one middle column.
  // A Badge between them (Title, Text, Badge, Stars) stays in that column too; Badges after the last of them sit to the side.
  // A part with `if` counts as what it shows, so it lands in the same place whether it's showing yet or not.
  const kind = (k: Node) => !(k instanceof HTMLElement) ? "" : k.dataset.part ? k.dataset.part
    : k.classList.contains("g-title") ? "Title" : k.classList.contains("g-text") ? "Text"
    : k.classList.contains("g-stars") ? "Stars" : k.classList.contains("g-initials") ? "" : k.classList.contains("g-badge") ? "Badge" : "";
  const kinds = kids.map(kind);
  let col: HTMLElement | null = null;
  kids.forEach((k, i) => {
    const what = kinds[i];
    let words = what === "Title" || what === "Text" || (!!col && what === "Stars");
    if (!words && col && what === "Badge") {
      let j = i;
      while (kinds[j] === "Badge") j++;
      words = kinds[j] === "Title" || kinds[j] === "Text" || kinds[j] === "Stars";
    }
    if (!words) { col = null; e.append(k); return; }
    if (!col) { col = document.createElement("div"); col.className = "g-col"; e.append(col); }
    col.append(k);
  });
  return e;
}
/** Card {copy}: a copy icon in the corner. It copies the words on the Card, one line for each Title and Text, and shows a tick. */
function copyButton(card: HTMLElement, what: () => string = () => [...card.querySelectorAll<HTMLElement>(".g-text, .g-title")].map((t) => t.textContent ?? "").join("\n")): HTMLElement {
  const b = document.createElement("button");
  b.type = "button"; b.className = "g-copy-button"; b.innerHTML = icons.copy!; b.setAttribute("aria-label", "Copy");
  b.addEventListener("keydown", (ev) => ev.stopPropagation()); // Enter copies; it doesn't also open a Card you can tap
  b.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    try { await navigator.clipboard.writeText(what()); }
    catch { toast("This browser didn't let the app copy. Select the words and copy them yourself."); return; }
    b.innerHTML = icons.tick!; b.setAttribute("aria-label", "Copied");
    setTimeout(() => { b.innerHTML = icons.copy!; b.setAttribute("aria-label", "Copy"); }, 1600);
  });
  return b;
}
/** A line of Glide, colored: "text", Components(, {styles}, → and the words that read as a sentence. */
const GLIDE_WORDS = new Set(["is", "if", "not", "and", "or", "has", "then", "catch", "each", "in", "of"]);
type Bit = [text: string, kind: string];
/** One line of Glide in colored pieces. Put back together they are the line, letter for letter. */
function glideBits(text: string): Bit[] {
  const out: Bit[] = [];
  const bit = (s: string, kind = "") => { if (s) out.push([s, kind]); };
  const re = /(^\s*[A-Z][A-Za-z]*(?=\s|$))|(--(?![a-z-]+=).*$)|("[^"]*"?|“[^”]*”?)|(\{[^}]*\}?)|(→|->)|([A-Z][A-Za-z]*(?=\())|(\b\d+(?:\.\d+)?\b)|([a-z]+:)|([A-Za-z]+)/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > at) bit(text.slice(at, m.index));
    const [all, lead, note, str, style, arrow, comp, num, key, word] = m;
    if (lead) { const w = all.trimStart(); bit(all.slice(0, all.length - w.length)); bit(w, "part"); }
    else if (note) bit(all, "note");
    else if (str) bit(all, "text");
    else if (style) bit(all, "style");
    else if (arrow) bit(all, "go");
    else if (comp) bit(all, "part");
    else if (num) bit(all, "number");
    else if (key) bit(all, "key");
    else if (word && GLIDE_WORDS.has(word)) bit(all, "word");
    else bit(all);
    at = m.index! + all.length;
  }
  bit(text.slice(at));
  return out;
}
const bitNode = ([text, kind]: Bit): Node => {
  if (!kind) return document.createTextNode(text);
  const b = document.createElement("span");
  b.className = `g-code-${kind}`; b.textContent = text;
  return b;
};
function colorGlide(line: HTMLElement) {
  const body = document.createElement("span");
  body.className = "g-code-line";
  body.append(...glideBits(line.textContent ?? "").map(([t, kind]) => bitNode([kind === "go" ? "→" : t, kind])));
  line.replaceChildren(body);
}
export const Title = (text: Get<unknown>, o: Opts) => {
  const e = live(el("h2", "g-title", o), text);
  if (e.classList.contains("g-copy")) e.append(copyButton(e, () => str(text()))); // {copy}: an icon after the words
  return e;
};
export const Text = (text: Get<unknown>, o: Opts) => live(el("p", "g-text", o), text);
/** {initials}: "Tola Ade" → "TA" in a round badge, its color picked from the name so each person keeps theirs. */
const initialsOf = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? "").join("").toUpperCase();
const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 360, 7);
export const Badge = (text: Get<unknown>, o: Opts) => {
  if (!o.cls?.includes("g-initials")) return live(el("span", "g-badge", o), text);
  const e = el("span", "g-badge", o);
  e.setAttribute("aria-hidden", "true"); // the name is written beside it
  effect(() => { const name = str(text()); e.textContent = initialsOf(name); e.style.setProperty("--g-initials-hue", String(hueOf(name))); });
  return e;
};
/** An address people can safely be sent to: a web page, an email, a phone call or a text message. Anything else (like
 *  javascript: in a row someone else wrote) gives back nothing. */
const SAFE = /^(https?|mailto|tel|sms):$/;
function safeAddress(where: string, kinds = SAFE): string {
  try { return kinds.test(new URL(where, document.baseURI).protocol) ? where : ""; } catch { return ""; }
}
/** Link("GitHub", to: "https://…"): words that open a web address in a new tab, or a screen here when it starts with /.
 *  With no address (an empty value), or one that isn't safe to open, it hides itself. */
export function Link(text: Get<unknown> | undefined, to: Get<unknown> | undefined, o: Opts, inside?: Node[]) {
  const me = active;
  const a = el("a", "g-link", o) as HTMLAnchorElement;
  if (text) { live(a, text); brandLogo(a, text); }
  if (inside) { a.classList.add("g-link-holds"); a.append(...inside); } // Link(to: …) holding a logo and words: one tappable badge
  effect(() => {
    const where = safeAddress(String(to?.() ?? "").trim());
    a.hidden = !where;
    if (!where) a.removeAttribute("href");
    else if (where.startsWith("/")) { a.href = inApp(where, me); a.removeAttribute("target"); a.removeAttribute("rel"); }
    else { a.href = where; a.target = "_blank"; a.rel = "noopener noreferrer"; }
  });
  a.addEventListener("click", (e) => {
    const where = String(to?.() ?? "").trim();
    e.stopPropagation(); // a Link in a tappable Card opens the link, not the Card
    if (where.startsWith("/") && !elsewhere(e, a)) { e.preventDefault(); go(where, undefined, me); }
  });
  return a;
}
/** Stars(app.rating): the number, then five stars painted up to it, out of 5: 4.7 fills four and most of the fifth. */
export function Stars(value: Get<unknown>, o: Opts, pick?: Signal<unknown>) {
  if (pick) return pickStars(pick, o);
  const e = el("span", "g-stars", o);
  e.setAttribute("role", "img");
  const num = el("span", "g-stars-num"), box = el("span", "g-stars-box");
  const empty = el("span", "g-stars-empty"), fill = el("span", "g-stars-fill");
  empty.textContent = fill.textContent = "★★★★★";
  for (const x of [num, box]) x.setAttribute("aria-hidden", "true");
  box.append(empty, fill);
  e.append(num, box);
  effect(() => {
    const n = Math.max(0, Math.min(5, Number.parseFloat(str(value())) || 0));
    num.textContent = String(Math.round(n * 10) / 10);
    fill.style.width = `${(n / 5) * 100}%`; // the painted copy is cut off where the rating ends
    e.setAttribute("aria-label", `${n} out of 5 stars`);
  });
  return e;
}
/** Stars(myStars, pick): five stars to tap. Tapping the third sets myStars to 3, then does what → says. */
function pickStars(value: Signal<unknown>, o: Opts) {
  const tap = o.tap;
  const row = el("div", "g-stars g-stars-pick", { ...o, tap: undefined });
  row.setAttribute("role", "radiogroup");
  row.setAttribute("aria-label", "Your rating");
  const stars = [1, 2, 3, 4, 5].map((n) => {
    const b = el("button", "g-star", { tap: () => { value.set(n); tap?.(); } });
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", `${n} star${n > 1 ? "s" : ""}`);
    b.textContent = "★";
    return b;
  });
  effect(() => {
    const now = Number(value()) || 0;
    stars.forEach((b, i) => { b.classList.toggle("g-on", i < now); b.setAttribute("aria-checked", String(i + 1 === now)); });
  });
  row.append(...stars);
  return row;
}
export function Button(text: Get<unknown>, o: Opts) {
  const e = live(el("button", "g-button", o), text);
  // Button("‹") → back: a round arrow button. Screen readers still hear "Back".
  effect(() => {
    const t = str(text()).trim();
    e.classList.toggle("g-round", [...t].length === 1);
    if (/^[‹←<]$/.test(t)) e.setAttribute("aria-label", "Back"); else if (!brandFor(t)) e.removeAttribute("aria-label");
  });
  brandLogo(e, text);
  return e;
}
export const Divider = (o: Opts) => el("hr", "g-divider", o);
/** A spinner, with its words beside it: Loader("Loading your apps…"). */
export function Loader(text: Get<unknown> | undefined, o: Opts) {
  const e = el("div", "g-loader", o);
  e.setAttribute("role", "status");
  const spin = document.createElement("span");
  spin.className = "g-loader-spin";
  spin.setAttribute("aria-hidden", "true");
  e.append(spin);
  if (text) live(e.appendChild(document.createElement("span")), text).className = "g-loader-text";
  else e.setAttribute("aria-label", "Loading");
  return e;
}
/** Is the app showing its light look right now? theme: auto follows the device, and changes when it does. */
let byDay: ReturnType<typeof signal<boolean>> | undefined;
function isLight(): boolean {
  if (!byDay) {
    const theme = document.documentElement.dataset.theme;
    const device = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: light)") : undefined;
    byDay = signal(theme === "light" || (theme === "auto" && !!device?.matches));
    if (theme === "auto") device?.addEventListener?.("change", (x) => byDay!.set(x.matches));
  }
  return byDay();
}
/** Image("home.jpg", light: "home-light.jpg"): the second picture shows while the app looks light. */
export function Image(src: Get<unknown>, about: Get<unknown> | undefined, lazy: boolean, o: Opts, light?: Get<unknown>) {
  const e = el("img", "g-image", o);
  if (lazy) e.loading = "lazy";
  // No picture, or one that won't load: an empty tile, not the browser's broken-picture mark.
  e.addEventListener("error", () => e.classList.add("g-empty"));
  e.addEventListener("load", () => e.classList.remove("g-empty"));
  effect(() => { const s = (light && isLight() && str(light())) || str(src()); e.classList.toggle("g-empty", !s); if (s) e.src = s; else e.removeAttribute("src"); });
  effect(() => { e.alt = str(about?.()); });
  // An app icon lends its colors to the Card around it, for the soft glow in a tile's corner.
  if (e.classList.contains("g-icon")) queueMicrotask(() => {
    const card = e.parentElement?.closest(".g-card") as HTMLElement | null;
    if (card && e.getAttribute("src")) card.style.setProperty("--g-icon", `url("${e.src.replace(/"/g, "%22")}")`);
  });
  return e;
}
/** Video("intro.mp4", about: "…"): plays by itself, without sound and on a loop, only while it's on screen.
 *  If the phone asks for less motion it waits for a tap on play instead.
 *  On a computer a button in the corner opens it large over the page; the button, Esc or a click beside it puts it back.
 *  Touch screens keep the player's own full-screen button, which can also turn sideways. */
export function Video(src: Get<unknown>, about: Get<unknown> | undefined, o: Opts) {
  const e = el("video", "g-video", o) as HTMLVideoElement;
  e.muted = true; e.loop = true; e.playsInline = true; e.controls = true; e.preload = "metadata";
  e.setAttribute("muted", ""); e.setAttribute("playsinline", "");
  effect(() => { e.src = str(src()); });
  effect(() => { const a = str(about?.()); if (a) e.setAttribute("aria-label", a); else e.removeAttribute("aria-label"); });
  if (!calm() && typeof IntersectionObserver === "function") {
    new IntersectionObserver(([x]) => { if (x?.isIntersecting) e.play()?.catch(() => {}); else e.pause(); }, { threshold: 0.5 }).observe(e);
  }
  const stage = document.createElement("div");
  if (typeof stage.showPopover !== "function" || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches)) return e;
  e.setAttribute("controlslist", "nofullscreen");
  const box = document.createElement("div"), b = document.createElement("button");
  box.className = "g-video-box"; stage.className = "g-video-stage"; stage.popover = "auto";
  b.type = "button"; b.className = "g-video-size";
  const show = (big: boolean) => { b.innerHTML = big ? icons.smaller! : icons.bigger!; b.setAttribute("aria-label", big ? "Make smaller" : "Make bigger"); };
  show(false);
  b.addEventListener("keydown", (ev) => ev.stopPropagation()); // like the copy button: Enter doesn't also open a Card you can tap
  b.addEventListener("click", (ev) => { ev.stopPropagation(); stage.togglePopover(); });
  stage.addEventListener("beforetoggle", (ev) => {
    const big = (ev as ToggleEvent).newState === "open";
    // Its place on the page stays open, so nothing below it moves.
    box.style.height = big ? `${box.offsetHeight}px` : "";
    if (big) stage.style.setProperty("--g-ratio", String(e.videoWidth / e.videoHeight || 16 / 9));
    show(big);
  });
  stage.append(e, b); box.append(stage);
  return box;
}
/** Model("models/gem.glb", about: "…") {spin}: a 3D model you can turn with a finger. */
export function Model(src: Get<unknown>, about: Get<unknown> | undefined, spin: boolean, o: Opts) {
  const e = el("figure", "g-model", o);
  const words = () => str(about?.()) || "A 3D model";
  view3d(e, () => ({ models: [{ src: str(src()), spin: false, scale: 1 }], camera: { kind: "orbit", spin } }), words);
  return e;
}

/** One part of a Scene, as Flash writes it. */
export type Part3D =
  | { kind: "model"; src: Get<unknown>; about?: Get<unknown>; spin: boolean; size?: string }
  | { kind: "light"; type: "sun" | "soft"; color?: string }
  | { kind: "camera"; type: "orbit" | "still"; spin: boolean };
const SCALE: Record<string, number> = { small: 0.5, normal: 1, large: 1.5, huge: 2, giant: 3 };
/** {amber} on a Light arrives as var(--g-amber); three.js needs the color itself. */
const colorOf = (c?: string) => {
  const v = c?.match(/^var\((--[\w-]+)\)$/)?.[1];
  return v ? getComputedStyle(document.documentElement).getPropertyValue(v).trim() || undefined : c;
};

/** Scene: several Models side by side, with a Light and a Camera. */
export function Scene(about: Get<unknown> | undefined, parts: Part3D[], o: Opts) {
  const e = el("figure", "g-model g-scene", o);
  const models = parts.filter((p) => p.kind === "model");
  const light = parts.find((p) => p.kind === "light");
  const camera = parts.find((p) => p.kind === "camera");
  if (camera?.type === "still") e.classList.add("g-model-still");
  const words = () => str(about?.()) || `A 3D scene: ${models.map((m) => str(m.about?.())).filter(Boolean).join(", ") || "3D models"}`;
  view3d(e, () => ({
    models: models.map((m) => ({ src: str(m.src()), spin: m.spin, scale: SCALE[m.size ?? "normal"] ?? 1 })),
    light: light && { kind: light.type, color: colorOf(light.color) },
    camera: camera && { kind: camera.type, spin: camera.spin },
  }), words);
  return e;
}

/** Can this device draw 3D? (Test runners and some very old phones can't.) */
const can3D = () => {
  if (typeof WebGLRenderingContext === "undefined") return false;
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; }
};
type Spec3D = { models: { src: string; spin: boolean; scale: number }[]; light?: { kind: "sun" | "soft"; color?: string }; camera?: { kind: "orbit" | "still"; spin: boolean } };
/** The shared part of Model and Scene. The about: words show first, and stay if the device can't draw 3D.
 *  three.js loads only now, when 3D appears on a screen. */
function view3d(e: HTMLElement, spec: () => Spec3D, words: () => string) {
  e.setAttribute("role", "img");
  effect(() => e.setAttribute("aria-label", words()));
  const note = e.appendChild(document.createElement("figcaption"));
  note.className = "g-model-note";
  const flat = (text: string) => { e.classList.remove("g-model-loading"); e.classList.add("g-model-flat"); note.textContent = text; };
  if (!can3D()) { effect(() => flat(words())); return; }
  const spinner = document.createElement("span");
  spinner.className = "g-loader-spin"; spinner.setAttribute("aria-hidden", "true");
  let stop = () => {}, turn = 0;
  onCleanup(() => { turn++; stop(); });
  effect(() => {
    const what = spec(), mine = ++turn;
    stop(); stop = () => {};
    e.classList.remove("g-model-flat"); e.classList.add("g-model-loading"); note.replaceChildren(spinner);
    import("@glide-dev/3d").then((three) => {
      if (mine !== turn) return; // the screen changed while three.js was on its way
      stop = three.show(e, what, { calm: calm(), done: (problem) => problem ? flat(problem) : (e.classList.remove("g-model-loading"), note.replaceChildren()) });
    }, () => { if (mine === turn) flat(`${words()} (3D couldn't start here)`); });
  });
}

export function Input(value: Signal<unknown>, hint: Get<unknown> | undefined, o: Opts) {
  if (o.cls?.includes("g-code")) return codeBox(value, hint, o);
  if (o.cls?.includes("g-tall")) { // {tall}: many lines, and it grows with what's written
    const t = el("textarea", "g-input", o);
    t.rows = 6;
    t.addEventListener("input", () => value.set(t.value));
    effect(() => { const v = str(value()); if (t.value !== v) t.value = v; });
    effect(() => { t.placeholder = str(hint?.()); t.setAttribute("aria-label", str(hint?.()) || "Text"); });
    return t;
  }
  const e = el("input", "g-input", o);
  // {private}: dots instead of what's typed, never remembered or spell-checked (a PIN, a key)
  const hide = o.cls?.includes("g-private") ?? false;
  e.type = hide ? "password" : "text";
  if (hide) { e.autocomplete = "off"; e.spellcheck = false; e.setAttribute("autocapitalize", "off"); }
  // {number}: the phone's number keys, and only a number gets in
  const digits = o.cls?.includes("g-number") ?? false;
  if (digits) { e.inputMode = "decimal"; e.autocomplete = "off"; }
  const tidy = (v: string) => v.replace(/(\d),(?=\d{1,2}$)/, "$1.").replace(/[^\d.]/g, "").replace(/^([^.]*\.[^.]*)\..*$/, "$1");
  e.addEventListener("input", () => { if (digits) { const v = tidy(e.value); if (v !== e.value) e.value = v; } value.set(e.value); });
  effect(() => { const v = str(value()); if (e.value !== v) e.value = v; });
  effect(() => { e.placeholder = str(hint?.()); e.setAttribute("aria-label", str(hint?.()) || "Text"); });
  return e;
}
/** Input(myApp) {code}: a box to type Glide in. Tab adds two spaces; a new line starts where the last one did,
 *  and two spaces further in under a part that holds others (Screen, Card, List, Sheet). -> becomes →.
 *  The code is colored, and when the typing stops a mistake turns red, with what's wrong under the box.
 *  The colors are a copy of the text painted behind the box, whose own letters are see-through. */
function codeBox(value: Signal<unknown>, hint: Get<unknown> | undefined, o: Opts) {
  const box = document.createElement("div");
  box.className = "g-codebox";
  const paper = document.createElement("div"), ink = document.createElement("pre"), note = document.createElement("p");
  paper.className = "g-codebox-paper"; ink.className = "g-codebox-ink"; ink.setAttribute("aria-hidden", "true");
  note.className = "g-codebox-note"; note.setAttribute("aria-live", "polite"); note.hidden = true;
  const e = el("textarea", "g-input", o);
  e.spellcheck = false; e.autocomplete = "off"; e.setAttribute("autocapitalize", "off"); e.setAttribute("autocorrect", "off");
  e.rows = 12;
  paper.append(ink, e); box.append(paper, note);
  const page = document.createElement("div");
  ink.append(page);
  const follow = () => { page.style.transform = `translate(${-e.scrollLeft}px, ${-e.scrollTop}px)`; };
  e.addEventListener("scroll", follow);
  type Wrong = { line: number; start: number; end: number; message: string };
  function paint(wrong: Wrong[] = []) {
    let from = 0;
    page.replaceChildren(...e.value.split("\n").map((text, i) => {
      const row = document.createElement("div");
      row.className = "g-codebox-row";
      const w = wrong.find((x) => x.line === i + 1);
      const start = w ? Math.max(0, w.start - from) : 0, end = w ? Math.min(text.length, w.end - from) : 0;
      let at = 0;
      for (const [t, kind] of glideBits(text)) {
        const cuts = [0, start - at, end - at, t.length].filter((c, k) => k === 0 || k === 3 || (!!w && c > 0 && c < t.length));
        for (let k = 0; k + 1 < cuts.length; k++) {
          const n = bitNode([t.slice(cuts[k], cuts[k + 1]), kind]);
          if (w && at + cuts[k]! >= start && at + cuts[k + 1]! <= end) { const u = document.createElement("span"); u.className = "g-codebox-slip"; u.append(n); row.append(u); }
          else row.append(n);
        }
        at += t.length;
      }
      if (!text) row.append("\u200b"); // an empty line is as tall as the others
      if (w) row.classList.add("g-codebox-wrong");
      from += text.length + 1;
      return row;
    }));
    note.textContent = wrong[0]?.message ?? ""; note.hidden = !wrong.length;
    if (wrong.length) e.setAttribute("aria-invalid", "true"); else e.removeAttribute("aria-invalid");
    follow();
  }
  let timer = 0, checked = "", gone = false;
  async function look() {
    clearTimeout(timer);
    const text = e.value;
    if (gone || text === checked) return;
    checked = text;
    if (!text.trim()) return;
    const flash = await import("@glide-dev/flash").catch(() => null); // no signal: the colors stay, the check waits
    if (!flash) { checked = ""; return; }
    if (gone || e.value !== text) return;
    const wrong = flash.check(text).problems.filter((p) => p.level === "error");
    if (wrong.length) paint(wrong);
  }
  const changed = () => { checked = ""; paint(); clearTimeout(timer); timer = window.setTimeout(() => void look(), 900); };
  const keep = () => { value.set(e.value); };
  const put = (text: string) => { e.setRangeText(text, e.selectionStart, e.selectionEnd, "end"); changed(); keep(); };
  e.addEventListener("keydown", (ev) => {
    if (ev.key === "Tab" && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); put("  "); }
    else if (ev.key === "Enter" && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey) {
      ev.preventDefault();
      const line = e.value.slice(e.value.lastIndexOf("\n", e.selectionStart - 1) + 1, e.selectionStart);
      const lead = /^ */.exec(line)![0];
      const holds = /^\s*(Screen|Card|List|Sheet|Scene)\b/i.test(line);
      put("\n" + lead + (holds ? "  " : ""));
    }
  });
  e.addEventListener("input", (ev) => {
    const at = e.selectionStart;
    if ((ev as InputEvent).data === ">" && e.value.slice(at - 2, at) === "->") e.setRangeText("→", at - 2, at, "end");
    changed(); keep();
  });
  e.addEventListener("blur", () => void look()); // pressing Run says what's wrong straight away
  effect(() => { const v = str(value()); if (e.value !== v || !page.firstChild) { e.value = v; changed(); } });
  effect(() => { e.placeholder = str(hint?.()); e.setAttribute("aria-label", str(hint?.()) || "Your Glide"); });
  onCleanup(() => { gone = true; clearTimeout(timer); });
  return box;
}
/** Upload(logo, to: "pictures"): a button that picks a picture (or a video, or many) and sends it to Supabase Storage.
 *  The value becomes its web address, or a list of them with many. What's added shows below, each with a way to take it off. */
export function Upload(base: string, key: string, value: Signal<unknown>, bucket: string, many: boolean, video: boolean, hint: Get<unknown> | undefined, o: Opts) {
  const box = el("div", "g-upload", o);
  const input = document.createElement("input");
  input.type = "file"; input.hidden = true; input.multiple = many;
  input.accept = video ? "video/mp4,video/webm,video/quicktime" : "image/png,image/jpeg,image/webp";
  const pick = document.createElement("button");
  pick.type = "button"; pick.className = "g-button g-ghost g-upload-pick";
  const shelf = document.createElement("div");
  shelf.className = "g-upload-shelf";
  let busy = false;
  const words = () => str(hint?.()) || (video ? "Add a video" : many ? "Add pictures" : "Add a picture");
  const label = () => { pick.textContent = busy ? "Sending…" : words(); pick.disabled = busy; pick.setAttribute("aria-busy", String(busy)); };
  const files = (): string[] => { const v = value(); return Array.isArray(v) ? v.map(str).filter(Boolean) : str(v) ? [str(v)] : []; };
  pick.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const chosen = Array.from(input.files ?? []);
    input.value = "";
    if (!chosen.length) return;
    busy = true; label();
    try {
      for (const f of chosen) {
        const url = await sendFile(base, key, bucket, f, video);
        value.set(many ? [...files(), url] : url);
      }
    } catch (e) { toast(e instanceof Error ? e.message : "I couldn't send that file."); }
    busy = false; label();
  });
  effect(label);
  effect(() => {
    const all = files();
    shelf.replaceChildren(...all.map((src, i) => {
      const tile = document.createElement("div");
      tile.className = "g-upload-tile";
      const look = video ? Object.assign(document.createElement("video"), { src, muted: true, playsInline: true, preload: "metadata" }) : Object.assign(document.createElement("img"), { src, alt: "", loading: "lazy" });
      const off = document.createElement("button");
      off.type = "button"; off.className = "g-upload-off"; off.textContent = "×";
      off.setAttribute("aria-label", video ? "Take off this video" : `Take off picture ${i + 1}`);
      off.addEventListener("click", () => value.set(many ? all.filter((_, j) => j !== i) : ""));
      tile.append(look, off);
      return tile;
    }));
    shelf.hidden = !all.length;
  });
  box.append(pick, input, shelf);
  return box;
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
/** Choice(category, All, Games, Tools): pills; tapping one picks it. */
export function Choice(value: Signal<unknown>, choices: unknown[], o: Opts) {
  const tap = o.tap;
  const row = el("div", "g-choice", { ...o, tap: undefined });
  row.setAttribute("role", "radiogroup");
  for (const c of choices) {
    const b = el("button", "g-pill", { tap: () => { value.set(c); tap?.(); } });
    b.textContent = str(c);
    b.setAttribute("role", "radio");
    effect(() => b.setAttribute("aria-checked", String(eq(value(), c))));
    row.append(b);
  }
  return row;
}
/** Steps(2, "Sign in", "Your app", Check): a bar of steps. Earlier ones are done, the current one is lit.
 *  The first value is a number (1 is the first step) or a step's name. */
export function Steps(current: Get<unknown>, names: unknown[], o: Opts) {
  const e = el("ol", "g-steps", o);
  e.setAttribute("aria-label", "Steps");
  const items = names.map((n) => { const li = el("li", "g-step"); li.textContent = str(n); e.append(li); return li; });
  effect(() => {
    const v = current();
    const byName = names.findIndex((n) => eq(n, v));
    const at = byName >= 0 ? byName : Math.round(Number.parseFloat(str(v)) || 0) - 1;
    items.forEach((li, i) => {
      li.classList.toggle("g-done", i < at);
      li.classList.toggle("g-now", i === at);
      if (i === at) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    e.dataset.of = at >= 0 && at < names.length ? `Step ${at + 1} of ${names.length}` : "";
  });
  return e;
}
/** Slides(every: 5): the Cards under it fade from one to the next by themselves. Dots underneath jump to any slide.
 *  It waits while the mouse or the keyboard is on it, or the page is out of sight, and never moves on a phone that asks for less motion. */
export function Slides(every: Get<unknown>, o: Opts, kids: Node[], place?: Signal<unknown>) {
  const e = el("section", "g-slides", o);
  e.setAttribute("aria-roledescription", "slides");
  e.setAttribute("aria-label", "Slides");
  const stage = el("div", "g-slides-stage");
  const slides = kids.filter((k): k is HTMLElement => k instanceof HTMLElement);
  slides.forEach((s, i) => { s.classList.add("g-slide"); s.setAttribute("aria-roledescription", "slide"); s.setAttribute("aria-label", `${i + 1} of ${slides.length}`); });
  stage.append(...slides);
  const dots = el("div", "g-slides-dots");
  const marks = slides.map((_, i) => { const d = el("button", "g-slides-dot", { tap: () => { show(i); } }); d.setAttribute("aria-label", `Slide ${i + 1} of ${slides.length}`); dots.append(d); return d; });
  e.append(stage, dots);
  let at = 0, held = false;
  const show = (i: number) => {
    at = (i + slides.length) % slides.length;
    slides.forEach((s, j) => { s.classList.toggle("g-on", j === at); s.inert = j !== at; s.setAttribute("aria-hidden", String(j !== at)); });
    marks.forEach((d, j) => { if (j === at) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
    if (place && Number(place.peek()) !== at + 1) place.set(at + 1);
  };
  show(0);
  // Slides(every: 5, at: page): page is the slide showing, 1 for the first; setting page moves the slides there.
  if (place) effect(() => { const n = Math.round(Number.parseFloat(str(place())) || 1) - 1; if (n !== at && n >= 0 && n < slides.length) show(n); });
  const hold = (on: boolean) => () => { held = on; };
  e.addEventListener("pointerenter", hold(true)); e.addEventListener("pointerleave", hold(false));
  e.addEventListener("focusin", hold(true)); e.addEventListener("focusout", hold(false));
  if (!calm() && slides.length > 1) {
    let last = Date.now();
    const timer = setInterval(() => {
      const secs = Math.max(3, Number.parseFloat(str(every())) || 6);
      if (held || (typeof document !== "undefined" && document.hidden)) { last = Date.now(); return; }
      if (Date.now() - last >= secs * 1000) { last = Date.now(); show(at + 1); }
    }, 250);
    onCleanup(() => clearInterval(timer));
  }
  return e;
}
/** Meter(balance, of: lastTopUp) {green}: a bar filled by how much of the whole there is (out of 100 without of:).
 *  It never goes below empty or past full, and it glides when the value changes. */
let dials = 0;
export function Meter(part: Get<unknown>, whole: Get<unknown>, o: Opts, inside: Node[] = []) {
  // {ring}: a round dial, with what's indented under the Meter in its middle
  const ring = o.cls?.includes("g-ring") ?? false;
  const e = el("div", ring ? "g-dial" : "g-meter", o);
  const bar = ring ? el("div", "g-dial-bar") : e;
  bar.setAttribute("role", "meter");
  if (bar !== e) bar.setAttribute("aria-label", "Progress");
  const fill = el("span", "g-meter-fill");
  let arc: SVGElement | undefined;
  if (ring) {
    const paint = `g-dial-${++dials}`;
    bar.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${paint}" x1="0" y1="1" x2="1" y2="0"><stop class="g-dial-a"/><stop offset="1" class="g-dial-b"/></linearGradient></defs><circle class="g-dial-back" cx="60" cy="60" r="53"/><circle class="g-dial-arc" cx="60" cy="60" r="53" pathLength="100" stroke="url(#${paint})"/></svg>`;
    arc = bar.querySelector<SVGElement>(".g-dial-arc")!;
    const middle = el("div", "g-dial-in");
    middle.append(...inside);
    e.append(bar, middle);
  } else e.append(fill);
  effect(() => {
    const p = Number.parseFloat(str(part())) || 0, w = Number.parseFloat(str(whole())) || 0;
    const share = w > 0 ? Math.max(0, Math.min(1, p / w)) : 0;
    if (arc) { arc.style.strokeDasharray = `${Math.round(share * 1000) / 10} 100`; arc.style.opacity = share > 0 ? "1" : "0"; }
    else fill.style.width = `${Math.round(share * 1000) / 10}%`;
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(Math.max(w, 0)));
    bar.setAttribute("aria-valuenow", String(Math.max(0, Math.min(p, Math.max(w, 0)))));
    bar.setAttribute("aria-valuetext", `${Math.round(share * 100)}%`);
  });
  return e;
}
/** A row in a List that goes somewhere: `Account → /account`. */
export function Row(text: Get<unknown>, o: Opts) {
  const e = live(el("div", "g-row-link", o), text);
  e.insertAdjacentHTML("beforeend", `<span class="g-chevron" aria-hidden="true">›</span>`);
  return e;
}
/** A List: each child gets its own row. swipe: slides. "tiles": small tiles side by side, each as wide as it needs. */
export function List(o: Opts, kids: Node[], swipe: boolean | "tiles" = false) {
  const ul = el("ul", swipe === "tiles" ? "g-list g-swipe g-tiles" : swipe ? "g-list g-swipe" : "g-list", o);
  if (swipe) { ul.tabIndex = 0; ul.setAttribute("aria-roledescription", "slides"); }
  for (const k of kids) {
    if (k instanceof HTMLElement && k.dataset.each !== undefined) { ul.append(k); continue; } // each makes its own rows
    const li = document.createElement("li");
    li.append(k);
    ul.append(li);
  }
  return ul;
}

/** Run(myApp): the Glide in myApp, running as a little app of its own, a moment after the typing stops.
 *  While it has a mistake, the last working app stays, dimmed, and the mistake shows in plain English below it.
 *  worked: a value that keeps the last code that worked, so a lesson can tell when a step is done.
 *  Flash, which reads Glide, only loads for a page that has a Run or a box to type Glide in. */
export function Run(source: Get<unknown>, o: Opts, worked?: Signal<unknown>) {
  const e = el("div", "g-run", o);
  const screen = document.createElement("div");
  screen.className = "g-run-screen";
  const note = document.createElement("p");
  note.className = "g-run-note";
  note.setAttribute("aria-live", "polite");
  e.append(screen, note);
  let app: App | null = null;
  let timer = 0;
  let gone = false;
  const say = (text: string, stale: boolean) => { note.textContent = text; note.hidden = !text; e.classList.toggle("g-run-stale", stale); };
  async function show(text: string) {
    if (gone) return;
    if (!text.trim()) { app?.stop(); app = null; screen.replaceChildren(); say("Your app shows up here.", false); worked?.set(""); return; }
    const [flash, $] = await Promise.all([import("@glide-dev/flash"), import("./index")]);
    if (gone) return;
    const r = flash.compile(text);
    if (!r.code) {
      const p = r.problems.find((x) => x.level === "error") ?? r.problems[0];
      say(p ? p.message : "Something in there isn't Glide yet.", !!app);
      return;
    }
    try {
      const made = new Function("$", r.code)($);
      const where = app?.screen();
      untrack(() => { app?.stop(); app = start(screen, made); if (where && made.screens[where]) app.go(`/${where}`); });
      say("", false);
      worked?.set(text);
    } catch (err) {
      say(`Your app hit a problem: ${err instanceof Error ? err.message : String(err)}`, !!app);
    }
  }
  effect(() => {
    const text = str(source());
    clearTimeout(timer);
    timer = window.setTimeout(() => void show(text), app ? 300 : 0);
  });
  onCleanup(() => { gone = true; clearTimeout(timer); app?.stop(); });
  return e;
}

// ── if and each ──────────────────────────────────────────────
/** `… if condition`: shows its part only while the condition is true. */
export function when(cond: Get<boolean>, build: () => Node[], part?: string) {
  const box = document.createElement("span");
  box.style.display = "contents";
  box.dataset.when = ""; // a List hides a row whose only part is hidden
  if (part) box.dataset.part = part; // what it shows, so a Card {row} can place it even while it's hidden
  // only a new answer rebuilds the part, so a timer or a box being typed in isn't started again
  const answer = computed(() => {
    const before = unsure, yes = !!cond();
    return unsure === before && yes; // it reads a table that hasn't arrived yet: wait for it
  });
  effect(() => {
    const show = answer();
    untrack(() => box.replaceChildren(...(show ? build() : [])));
  });
  return box;
}
/** `List(each app in apps)`: one row per item. A Loader shows while Data loads. */
/** `each app in apps if …`: the items the condition holds for. */
export function only(list: unknown, ok: (item: Get<unknown>) => boolean): unknown[] {
  const arr = Array.isArray(list) ? list : empty(list) ? [] : [list];
  return arr.filter((x) => ok(() => x));
}
/** none: what Otherwise shows when there's nothing to list. */
export function each(source: unknown, items: Get<unknown>, build: (item: Get<unknown>) => Node[], rows: boolean, none?: () => Node[]) {
  const box = document.createElement(rows ? "li" : "span");
  box.dataset.each = "";
  box.style.display = "contents";
  // Rows of a list in the app keep their place on the screen while they change, so they can slide and don't lose what's being typed.
  const shown = new Map<string | number, { row: Signal<unknown>; nodes: Node[]; stop: () => void }>();
  onCleanup(() => { for (const r of shown.values()) r.stop(); shown.clear(); });
  const own = (list: unknown): list is { id: string | number }[] => !isData(source) && Array.isArray(list) && list.length > 0 && list.every((r) => ["string", "number"].includes(typeof (r as { id?: unknown })?.id)) && new Set(list.map((r: { id: unknown }) => r.id)).size === list.length;
  effect(() => {
    const status = isData(source) ? { loading: source.loading(), failed: source.failed() } : { loading: false, failed: null };
    const list = items();
    untrack(() => {
      if (status.loading) return box.replaceChildren(Loader(() => "Loading", {}));
      if (status.failed) return box.replaceChildren(Text(() => status.failed, { cls: ["g-gray"] }));
      const arr = Array.isArray(list) ? list : empty(list) ? [] : [list];
      if (own(arr)) {
        const now = new Set(arr.map((r) => r.id));
        for (const [id, r] of shown) if (!now.has(id)) { r.stop(); shown.delete(id); }
        const nodes = arr.flatMap((item) => {
          const old = shown.get(item.id);
          if (old) { old.row.set(item); return old.nodes; }
          return root((stop) => {
            const row = signal<unknown>(item), kids = build(row);
            const li = rows ? document.createElement("li") : null;
            li?.append(...kids);
            const made = { row, nodes: li ? [li] : kids, stop };
            shown.set(item.id, made);
            return made.nodes;
          });
        });
        // Take out what's gone and slot in what's new; the rest stay put, so a slide isn't cut short.
        const stay = new Set(nodes);
        for (const n of [...box.childNodes]) if (!stay.has(n)) n.remove();
        nodes.forEach((n, i) => { if (box.childNodes[i] !== n) box.insertBefore(n, box.childNodes[i] ?? null); });
        return;
      }
      for (const r of shown.values()) r.stop();
      shown.clear();
      if (!arr.length && none) {
        const kids = none();
        if (!rows) return box.replaceChildren(...kids);
        const li = document.createElement("li");
        li.dataset.otherwise = "";
        li.append(...kids);
        return box.replaceChildren(li);
      }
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
// Each started app keeps its own screens and history, so a page can hold several
// (Sandbox's gallery). go() and back() act on the app you last touched.
interface Route { name: string; value?: unknown; path?: string }
/** url: this is the app's own page (#app), so the address bar follows the screens (Sandbox's previews leave it alone). */
interface Run { /** The folder the app lives in on its web host: "" at the top, "/water" at name.github.io/water. Paths inside the app never have it. */ folder?: string; host: HTMLElement; route: Signal<Route>; history: Route[]; screens: Record<string, () => Node>; url?: boolean; within?: Record<string, string>; name?: string; titles?: Record<string, string> }
const none: Run = { host: null as unknown as HTMLElement, route: signal<Route>({ name: "" }), history: [], screens: {} };
let active: Run = none;

/** The screen name a path points at: / is the first screen, /app/detail is Detail. */
function screenFor(path: string, app: Run = active): string {
  const parts = path.split("/").filter(Boolean);
  const names = Object.keys(app.screens);
  if (!parts.length) return names.find((n) => n.toLowerCase() === "home") ?? names[0] ?? "";
  const last = parts[parts.length - 1]!;
  const flat = last.replace(/-/g, "").toLowerCase(); // /my-apps is MyApps
  return names.find((n) => n.toLowerCase() === flat) ?? last.charAt(0).toUpperCase() + last.slice(1);
}
export function go(path: string, value?: unknown, app: Run = active) {
  const next: Route = { name: screenFor(path, app), value, path };
  closeSheets(); // going somewhere from inside a Sheet closes it
  const now = app.route.peek();
  if (next.name === now.name && next.value === now.value) return; // already there (another app's page is a new visit)
  app.history.push(app.route.peek());
  app.route.set(next);
  if (app.url) { putInBar(next, "push", app); if (scrollY) scrollTo({ top: 0 }); } // a new screen starts at its top
}
export function back(app: Run = active) {
  closeSheets();
  if (app.url && app.history.length) { history.back(); return; } // the browser's Back and ours stay the same thing
  const prev = app.history.pop();
  if (prev) app.route.set(prev);
  else if (app.route.peek().name !== screenFor("/", app)) go("/", undefined, app); // opened straight from a link: Back goes to the first screen
}
/** Put a screen in the address bar, with its value, so refresh and the browser's Back find it again. */
function putInBar(r: Route, how: "push" | "replace", app: Run) {
  const path = r.path ?? "/" + r.name.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
  const put = (state: Route) => how === "push" ? history.pushState(state, "", (app.folder ?? "") + path) : history.replaceState(state, "", (app.folder ?? "") + path);
  try { put(r); } catch { put({ name: r.name, path }); } // a value the browser can't keep: the screen alone
  nameTab(app);
}
/** The tab's title, and the address the browser shares, follow the screen that's open. */
function nameTab(app: Run) {
  if (!app.titles) return;
  document.title = app.titles[app.route.peek().name] ?? app.name ?? document.title;
  const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (link) link.href = new URL(location.pathname, link.href).href;
}
/** Where a link inside the app points, so it can open in a new tab and search engines can follow it. A preview's links stay put. */
const inApp = (path: string, app: Run) => app.url ? (app.folder ?? "") + path : "#";
/** Ctrl, Cmd or Shift with a click: the person wants a new tab or window, so the browser does it. */
const elsewhere = (e: MouseEvent, a: Element) => (e.ctrlKey || e.metaKey || e.shiftKey) && a.getAttribute("href") !== "#";
// A screen keeps the row it was opened with (→ /detail[app]). When that row's table is read again (after
// Change, Add or someone acting on it), the screen shows the new copy: the same id, from the same kind of rows.
const fresh = new Map<string, unknown>();
const freshness = signal(0);
const rowKey = (r: unknown) => r && typeof r === "object" && !Array.isArray(r) && "id" in r
  ? `${Object.keys(r).sort().join(",")}|${String((r as { id: unknown }).id)}` : undefined;
function freshRows(v: unknown) {
  let any = false;
  for (const r of Array.isArray(v) ? v : [v]) { const k = rowKey(r); if (k) { fresh.set(k, r); any = true; } }
  if (any) freshness.set(freshness.peek() + 1);
}
/** The value that came with `→ /detail[app]`. */
export const passed = () => active.route().value;
/** That value kept up to date: the newest copy of the same row, once its table has been read again. */
export const latest = (v: unknown) => {
  const k = rowKey(v);
  if (!k) return v;
  freshness();
  return fresh.get(k) ?? v;
};
export const currentScreen = () => active.route().name;

export function Nav(position: string, items: { label: string; path: string; show?: Get<boolean>; line?: number }[], o: Opts, extra: Node[] = []) {
  const me = active;
  const nav = el("nav", `g-nav${position === "top" ? " g-nav-top" : ""}`, o);
  nav.setAttribute("aria-label", "Main");
  // layout: site: the bar across the top starts with the app's name, which goes home
  if (position === "top" && document.documentElement.dataset.layout === "site") {
    const brand = el("a", "g-nav-brand", { tap: () => go(items[0]?.path ?? "/", undefined, me) });
    brand.href = inApp(items[0]?.path ?? "/", me);
    // its logo (icon: in app.glide, or the ◈ every app gets) sits before its name
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href;
    if (icon) { const logo = document.createElement("img"); logo.className = "g-nav-logo"; logo.src = icon; logo.alt = ""; logo.onerror = () => logo.remove(); brand.append(logo); }
    brand.append(me.name || document.title);
    nav.append(brand);
  }
  // with a Button in the bar, the links keep together, so a phone can give them a row of their own
  const links = extra.length ? nav.appendChild(el("div", "g-nav-links", {})) : nav;
  for (const it of items) {
    const a = el("a", "", { line: it.line, tap: () => go(it.path, undefined, me) });
    a.href = inApp(it.path, me);
    a.setAttribute("aria-label", it.label);
    a.dataset.label = it.label.toLowerCase();
    a.innerHTML = iconFor(it.label).html;
    const word = document.createElement("span"); // shown beside the icon on wide screens
    word.className = "g-nav-label"; word.textContent = it.label; word.setAttribute("aria-hidden", "true");
    a.append(word);
    // Learn → /learn if …: hidden while the condition is false, and while a table it reads is still on its way
    if (it.show) effect(() => { const before = unsure; const on = it.show!(); a.hidden = !on || unsure !== before; });
    effect(() => {
      // lit on its own screen, and on any screen that says it's in it: Screen(Lists, in: Learn)
      const now = me.route().name, home = screenFor(it.path, me), inside = me.within?.[now];
      if (now === home || (inside && (inside === home || inside.toLowerCase() === it.label.toLowerCase()))) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    links.append(a);
  }
  // a Button inside a top Nav sits at the end of the bar, like "Get started"
  if (extra.length) { const end = el("div", "g-nav-end", {}); end.append(...extra); nav.append(end); }
  if (position !== "top") nav.append(folder(nav));
  return nav;
}

// On a wide screen the dock can fold away into one menu icon at the top, and the app remembers that.
// On a phone the button is hidden: the bottom bar stays as it is.
const FOLDED = "glide-menu-folded";
const WELCOMED = "glide-welcomed";
function folder(nav: HTMLElement) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "g-nav-fold";
  b.innerHTML = icons.menu!.replace("<svg", '<svg class="g-i-menu"') + icons.fold!.replace("<svg", '<svg class="g-i-fold"');
  const set = (folded: boolean) => {
    nav.classList.toggle("g-nav-min", folded);
    b.setAttribute("aria-label", folded ? "Show menu" : "Hide menu");
    b.setAttribute("aria-expanded", String(!folded));
  };
  set(keep?.getItem(FOLDED) === "1");
  b.addEventListener("click", () => {
    const folded = !nav.classList.contains("g-nav-min");
    set(folded);
    try { folded ? keep?.setItem(FOLDED, "1") : keep?.removeItem(FOLDED); } catch { /* private mode */ }
  });
  return b;
}

function missing(name: string, me: Run) {
  return Screen({}, [
    Title(() => `There's no ${name} screen yet`, {}),
    Text(() => `Add Screen(${name}) to see it here.`, { cls: ["g-gray"] }),
    Button(() => "Go back", { tap: () => back(me), cls: ["g-ghost"] }),
  ]);
}

export interface App { stop(): void; go(path: string): void; screen(): string }
/** Start an app inside `target`: show the first screen, and switch when → goes somewhere. */
export function start(target: HTMLElement, app: { screens: Record<string, () => Node>; shared?: () => Node[]; first?: string; given?: string[]; settings?: Record<string, string>; within?: Record<string, string>; titles?: Record<string, string> }, folder = ""): App {
  const url = target.id === "app" && typeof history !== "undefined" && typeof location !== "undefined";
  const me: Run = { host: target, route: signal<Route>({ name: "" }), history: [], screens: app.screens, url, within: app.within, name: app.settings?.name, titles: app.titles, folder };
  resumeReminders();
  if (url && app.settings?.supabase && app.settings.supabaseKey) arrived(app.settings.supabase, app.settings.supabaseKey);
  // welcome: Welcome — shown instead of the first screen until someone leaves it once; the phone remembers.
  const welcome = app.settings?.welcome && app.screens[app.settings.welcome] ? app.settings.welcome : undefined;
  let greeting = !!welcome && keep?.getItem(WELCOMED) !== "1";
  // Where the address bar points: the screen saved there (with its value), or the one its path names.
  // A screen that needs a value (Screen(App[app])) can't open from a bare link, so that opens the first screen.
  const fromUrl = (home: string): Route => {
    const saved = history.state as Route | null;
    if (saved?.name && saved.name === welcome && !greeting) return { name: home, path: "/" }; // Back after the welcome: it's done
    if (saved?.name && me.screens[saved.name] && (saved.value !== undefined || !app.given?.includes(saved.name))) return saved;
    const path = (folder && `${location.pathname}/`.startsWith(`${folder}/`) ? location.pathname.slice(folder.length) : location.pathname) || "/";
    const name = screenFor(path, me);
    return me.screens[name] && !app.given?.includes(name) ? { name, path } : { name: home, path: "/" };
  };
  const popped = () => { closeSheets(); me.history.pop(); me.route.set(fromUrl(app.first ?? screenFor("/", me))); nameTab(me); };
  const touch = () => { active = me; };
  target.addEventListener("pointerdown", touch, true);
  target.addEventListener("focusin", touch, true);
  active = me;
  return root((stopAll) => {
    const slot = document.createElement("div");
    slot.style.display = "contents";
    target.replaceChildren(slot, ...(app.shared?.() ?? []));
    const home = app.first ?? screenFor("/", me);
    const opening = url ? fromUrl(home) : { name: home };
    me.route.set(greeting && opening.name === home ? { name: welcome!, path: "/" } : opening);
    if (url) { putInBar(me.route.peek(), "replace", me); addEventListener("popstate", popped); }
    let stopScreen = () => {};
    effect(() => {
      const name = me.route().name;
      target.classList.toggle("g-welcoming", greeting && name === welcome);
      if (greeting && name !== welcome) {
        greeting = false; me.history = me.history.filter((r) => r.name !== welcome); // Back doesn't return to the welcome
        try { keep?.setItem(WELCOMED, "1"); } catch { /* private mode: welcomed until the page closes */ }
      }
      untrack(() => {
        stopScreen();
        const prev = active;
        active = me; // passed() and Nav read this app while the screen is built
        try {
          root((stop) => {
            stopScreen = stop;
            slot.replaceChildren(me.screens[name] ? me.screens[name]!() : missing(name, me));
          });
        } finally { active = prev === none ? me : prev; }
      });
    });
    return {
      stop: () => {
        stopScreen(); stopAll(); target.replaceChildren();
        target.removeEventListener("pointerdown", touch, true);
        target.removeEventListener("focusin", touch, true);
        if (url) removeEventListener("popstate", popped);
        if (active === me) active = none;
      },
      go: (path: string) => go(path, undefined, me),
      screen: () => me.route.peek().name,
    };
  });
}

// ── Toast and Sheet ──────────────────────────────────────────
/** → Notify("Water", "Time for a glass"): a notification on the phone, from the app itself.
 *  The first time, the phone asks whether the app may send them. If it can't or isn't allowed, the words show as a Toast instead. */
// ── Plugin actions: Action(Confetti, from: "plugins/confetti/confetti.js") ──
// A plugin's JavaScript file exports one function as its default. → Confetti calls it with what
// was given in ( ), plus { name: value } for any named values. If it returns a promise, the
// rest of the chain waits for it, and catch: runs if it fails. If it gives back words, they show in a Toast.
const pluginActions = new Map<string, (...given: unknown[]) => unknown>();
export function addAction(name: string, fn: unknown) {
  const run = typeof fn === "function" ? fn : (fn as { default?: unknown } | null)?.default;
  if (typeof run === "function") pluginActions.set(name, run as (...given: unknown[]) => unknown);
}
export function useAction(name: string) {
  const fn = pluginActions.get(name);
  if (!fn) return () => toast(`The ${name} plugin isn't working: its JavaScript file doesn't give back a function.`);
  // If the plugin gives back words, they show in a Toast: return "Link copied".
  return async (...given: unknown[]) => { const said = await fn(...given); if (typeof said === "string" && said) toast(said); };
}

/** → code is ScanQR: the plugin's answer, to keep in a value. No answer (they closed it) stops the chain and changes nothing. */
export function askAction(name: string) {
  const fn = pluginActions.get(name);
  return async (...given: unknown[]) => {
    if (!fn) throw new Error(`The ${name} plugin isn't working: its JavaScript file doesn't give back a function.`);
    const answer = await fn(...given);
    if (answer === undefined || answer === null) throw STOPPED;
    return answer;
  };
}

export async function notify(title: string, words: string) {
  const fallback = () => toast(words ? `${title}: ${words}` : title);
  const N = typeof window !== "undefined" ? (window as { Notification?: typeof Notification }).Notification : undefined;
  if (!N) return fallback();
  let ok = N.permission;
  if (ok === "default") { try { ok = await N.requestPermission(); } catch { ok = "denied"; } }
  if (ok !== "granted") return fallback();
  const icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')?.href;
  try { // an installed app shows it through its service worker, which phones need
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) return void await reg.showNotification(title, { body: words, icon });
    new N(title, { body: words, icon });
  } catch { fallback(); }
}
// ── Reminders: → Notify("Water", "Time for a glass", in: "30 minutes") or at: "9:00" ──
// The phone keeps them, so a reminder still comes if the app was closed and opened again later:
// it shows as soon as the app opens. While the app is open it shows right on time.
const REMINDERS = "glide-reminders";
type Reminder = { title: string; words: string; when: number };
const timers = new Set<ReturnType<typeof setTimeout>>();
/** "30 minutes", "2 hours", "1 day", "45 seconds" → milliseconds, or undefined if it doesn't read as a wait. */
export function waitFor(said: string): number | undefined {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)\s*$/i.exec(said);
  if (!m) return undefined;
  const unit = m[2]!.toLowerCase()[0] === "s" ? 1e3 : m[2]!.toLowerCase().startsWith("m") ? 6e4 : m[2]!.toLowerCase()[0] === "h" ? 36e5 : m[2]!.toLowerCase()[0] === "d" ? 864e5 : 6048e5;
  return Number(m[1]) * unit;
}
/** "9:00", "21:30", "9am", "9:30 pm" → the next time the clock says that (today, or tomorrow if it's passed). */
export function nextTime(said: string, now = new Date()): Date | undefined {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/i.exec(said);
  if (!m) return undefined;
  let h = Number(m[1]); const min = Number(m[2] ?? 0); const half = m[3]?.toLowerCase();
  if (min > 59 || h > (half ? 12 : 23) || (half && h === 0)) return undefined;
  if (half === "pm" && h < 12) h += 12;
  if (half === "am" && h === 12) h = 0;
  const at = new Date(now); at.setHours(h, min, 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at;
}
let remembered: Reminder[] = []; // kept here too, for a phone that won't keep anything
const store = () => (typeof localStorage === "object" ? localStorage : undefined);
const reminders = (): Reminder[] => { try { const s = store()?.getItem(REMINDERS); return s ? JSON.parse(s) as Reminder[] : remembered; } catch { return remembered; } };
const keepReminders = (list: Reminder[]) => { remembered = list; try { store()?.setItem(REMINDERS, JSON.stringify(list)); } catch { /* private window */ } };
function due(r: Reminder) {
  const t = setTimeout(() => {
    timers.delete(t);
    keepReminders(reminders().filter((x) => !(x.when === r.when && x.title === r.title && x.words === r.words)));
    void notify(r.title, r.words);
  }, Math.max(0, r.when - Date.now()));
  timers.add(t);
}
/** Set the reminders the phone kept going again when the app opens; any that came due while it was closed show now. */
export function resumeReminders() { timers.forEach(clearTimeout); timers.clear(); reminders().forEach(due); }
export async function notifyLater(title: string, words: string, later: { in?: unknown; at?: unknown }) {
  const now = Date.now();
  const wait = later.in !== undefined ? waitFor(String(later.in)) : undefined;
  const at = later.at !== undefined ? nextTime(String(later.at)) : undefined;
  const when = wait !== undefined ? now + wait : at?.getTime();
  if (when === undefined) return toast(later.in !== undefined ? `"${String(later.in)}" isn't a wait Glide knows. Try "30 minutes" or "2 hours".` : `"${String(later.at)}" isn't a time Glide knows. Try "9:00" or "9pm".`);
  // Ask now, while the person is tapping: phones only ask after a tap.
  const N = typeof window !== "undefined" ? (window as { Notification?: typeof Notification }).Notification : undefined;
  if (N?.permission === "default") { try { await N.requestPermission(); } catch { /* asked again when it's due */ } }
  const r = { title, words, when };
  keepReminders([...reminders(), r]);
  due(r);
  const clock = new Date(when).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  toast(when - now < 864e5 && new Date(when).getDate() === new Date(now).getDate() ? `Reminder set for ${clock}` : `Reminder set for ${new Date(when).toLocaleDateString([], { weekday: "long" })} at ${clock}`);
}
export function toast(text: string) {
  const t = el("div", "g-toast g-animate-slide-up");
  t.setAttribute("role", "status");
  t.textContent = text;
  (active.host ?? document.body).append(t);
  setTimeout(() => t.remove(), 2400);
}
const open = new Set<() => void>();
const closeSheets = () => open.forEach((close) => close());
/** A Sheet. looks: ["g-popup"] opens it in the middle of the screen; ["g-drop"] gives it the drop corner. */
export function sheet(build: () => Node[], looks: string[] = []) {
  root((stop) => {
    const popup = looks.includes("g-popup");
    const back = el("div", `g-sheet-backdrop g-animate-fade${popup ? " g-popup-backdrop" : ""}`);
    const s = el("div", `g-sheet${popup ? "" : " g-animate-slide-up"} ${looks.join(" ")}`.trim());
    s.setAttribute("role", "dialog");
    s.setAttribute("aria-modal", "true");
    s.append(...build());
    // A button in a Sheet does its thing and the Sheet closes, like an action sheet; a Button {stay} keeps it open for the next step.
    s.addEventListener("click", (e) => { const b = (e.target as Element | null)?.closest?.(".g-button"); if (b && !b.classList.contains("g-stay")) queueMicrotask(() => close()); }, true);
    back.append(s);
    const close = () => { open.delete(close); stop(); back.remove(); };
    open.add(close);
    back.addEventListener("click", (e) => { if (e.target === back) close(); });
    back.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    (active.host ?? document.body).append(back);
  });
}

// ── install[app], open[app], remove[app], guide[app], and the installed and unfinished lists ──
// installed is kept on the phone, so My Apps remembers it after the app is closed.
const KEPT = "glide-installed", TO_FINISH = "glide-unfinished";
const keep = typeof localStorage === "object" ? localStorage : undefined;
function kept(where: string): unknown[] {
  try { const v = JSON.parse(keep?.getItem(where) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
const installedList = signal<unknown[]>(kept(KEPT));
const toFinish = signal<unknown[]>(kept(TO_FINISH));
session.set(keptSession());
/** The apps install[…] has added, newest first. */
export const installed = () => installedList();
const save = (list: unknown[]) => { installedList.set(list); try { keep?.setItem(KEPT, JSON.stringify(list)); } catch { /* private mode: kept until the page closes */ } };
/** The installed apps whose person hasn't said they're on the home screen yet. A web page can't look there, so the guide asks. */
export const unfinished = () => toFinish();
const setFinished = (app: unknown, done: boolean) => {
  const rest = toFinish.peek().filter((x) => !same(x, app));
  const list = !done && has(installedList.peek(), app) ? [app, ...rest] : rest;
  toFinish.set(list); try { keep?.setItem(TO_FINISH, JSON.stringify(list)); } catch { /* private mode: kept until the page closes */ }
};
const nameOf = (app: unknown) => str(at(app, ["name"])) || "It";

/** Get: keep the app in My Apps, then open its own site with ?install, where it offers to go on the home screen.
 *  A web page can't install another site's app itself; the browser only lets each app offer itself, on its own site. */
export function install(app: unknown) {
  if (empty(app)) return;
  fly(tapped); // first: once it's saved, the button you tapped may turn into "Added"
  if (!has(installedList.peek(), app)) save([app, ...installedList.peek()]);
  const url = str(at(app, ["url"]));
  const site = installAddress(url);
  if (!site) return toast(`${nameOf(app)} is in My Apps`);
  setFinished(app, false); // until the browser or the person says it's on the home screen
  putOnPhone(app, url, () => openToInstall(app, site));
}
/** guide[app]: the install steps again, for someone who closed them or lost the icon. Opens no tab by itself. */
export function guide(app: unknown) {
  if (empty(app)) return;
  const url = str(at(app, ["url"]));
  const site = installAddress(url);
  if (!site) return toast(`${nameOf(app)} has no address to open yet.`);
  putOnPhone(app, url, () => showSteps(app, site, false));
}
/** The browser's own install box where there is one, else the steps by hand. */
function putOnPhone(app: unknown, url: string, byHand: () => void) {
  const manifest = manifestAddress(url, str(at(app, ["manifest"])));
  const manifestId = str(at(app, ["manifestId"]));
  const nav = navigator as Navigator & { install?: (o: { manifest: string; manifestId?: string }) => Promise<unknown> };
  // Browsers with the Web Install API (Edge 158 and up) install it right here, after the person says yes in the browser's own box.
  // It must start inside the tap, so it's the first thing we do. Anywhere else: open the app's site and show the steps.
  if (manifest && typeof nav.install === "function") {
    nav.install(manifestId ? { manifest, manifestId } : { manifest }).then(
      () => { setFinished(app, true); toast(`${nameOf(app)} is installed`); },
      (e: { name?: string }) => {
        if (e?.name === "AbortError") return toast(`${nameOf(app)} is in My Apps. You can install it any time`);
        byHand(); // a browser box we couldn't use (no manifest there, say): the steps instead
      });
    return;
  }
  byHand();
}
function openToInstall(app: unknown, site: string) {
  // noopener makes window.open return null, so open without it and cut the link back to the store by hand
  const tab = window.open(site, "_blank");
  if (tab) try { tab.opener = null; } catch { /* another site's window: nothing to cut */ }
  showSteps(app, site, !!tab);
}
function showSteps(app: unknown, site: string, opened: boolean) {
  installSteps(nameOf(app), site, opened, window, (done) => {
    setFinished(app, done);
    if (!done && has(installedList.peek(), app)) toast(`${nameOf(app)} is waiting in My Apps`);
  });
}
/** Where an app's install file is: its own `manifest` address if it gave one, else manifest.json beside its page (Glide builds put it there). */
export function manifestAddress(url: string, own = ""): string {
  try {
    const u = new URL(own || "manifest.json", new URL(url));
    return /^https?:$/.test(u.protocol) ? u.toString() : "";
  } catch { return ""; }
}
/** The app's address with ?install added, so its install offer shows straight away. Empty when there's no usable address. */
export function installAddress(url: string): string {
  if (!url) return "";
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return ""; u.searchParams.set("install", ""); return u.toString().replace(/install=(&|$|#)/, "install$1"); } catch { return ""; }
}
export function uninstall(app: unknown) {
  save(installedList.peek().filter((x) => !same(x, app)));
  setFinished(app, true); // nothing left to finish
  toast(`${nameOf(app)} is gone from My Apps`);
}
/** Open the app's own site. That's where a web app installs itself: Glide's install bar shows there. */
export function openApp(app: unknown) {
  const url = safeAddress(str(at(app, ["url"])).trim(), /^https?:$/);
  if (!url) return toast(`${nameOf(app)} has no address to open yet.`);
  window.open(url, "_blank", "noopener");
}
/** The icon near what you tapped flies into the My Apps tab, which bumps to say "got it". */
function fly(from: HTMLElement | null) {
  const nav = (active.host ?? document).querySelector<HTMLElement>(".g-nav");
  const links = nav ? Array.from(nav.querySelectorAll<HTMLElement>("a")) : [];
  const target = links.find((a) => /my apps|installed|library|downloads|apps/.test(a.dataset.label ?? "")) ?? links[links.length - 1];
  if (!target) return;
  const bump = () => { target.classList.remove("g-bump"); void target.offsetWidth; target.classList.add("g-bump"); };
  const icon = from?.closest(".g-card")?.querySelector<HTMLElement>(".g-icon") ?? from?.closest(".g-screen")?.querySelector<HTMLElement>(".g-icon");
  if (!icon || calm() || typeof icon.animate !== "function") return bump();
  const a = icon.getBoundingClientRect(), b = target.getBoundingClientRect();
  const ghost = icon.cloneNode(true) as HTMLElement;
  ghost.className = "g-image g-icon g-flying";
  Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  ghost.animate([
    { transform: "translate(0, 0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 120}px) scale(.6) rotate(-12deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(.15)`, opacity: 0.2 },
  ], { duration: 750, easing: "cubic-bezier(.5,0,.4,1)" }).finished.then(() => { ghost.remove(); bump(); }, () => ghost.remove());
}
