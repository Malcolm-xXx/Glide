// ◈ Signals: the tiny engine that updates only what changed.
// A signal holds a value. An effect runs once, remembers which signals it read,
// and runs again only when one of those changes. No Virtual DOM, no diffing.

type Run = { (): void; deps: Set<Set<Run>>; alive: boolean; children: (() => void)[] };
let current: Run | null = null;
/** Stop functions of effects made while building something; cleared when that thing is rebuilt. */
let owner: (() => void)[] | null = null;
let batching = 0;
const queue = new Set<Run>();

export interface Signal<T> {
  (): T;
  set(value: T): void;
  /** Read without being remembered by the effect that is running. */
  peek(): T;
}

export function signal<T>(value: T): Signal<T> {
  const subs = new Set<Run>();
  const read = (() => {
    if (current) { subs.add(current); current.deps.add(subs); }
    return value;
  }) as Signal<T>;
  read.peek = () => value;
  read.set = (next: T) => {
    if (Object.is(next, value)) return;
    value = next;
    for (const run of [...subs]) queue.add(run);
    if (!batching) flush();
  };
  return read;
}

function flush() {
  while (queue.size) {
    const [run] = queue;
    queue.delete(run!);
    if (run!.alive) run!();
  }
}

/** Run fn now and again whenever a signal it read changes. Returns a stop function. */
export function effect(fn: () => void): () => void {
  const run = (() => {
    for (const subs of run.deps) subs.delete(run);
    run.deps.clear();
    for (const stop of run.children.splice(0)) stop(); // effects made last time are rebuilt
    const prev = current, prevOwner = owner;
    current = run; owner = run.children;
    try { fn(); } finally { current = prev; owner = prevOwner; }
  }) as Run;
  run.deps = new Set();
  run.alive = true;
  run.children = [];
  const stop = () => {
    run.alive = false;
    for (const subs of run.deps) subs.delete(run);
    run.deps.clear();
    for (const s of run.children.splice(0)) s();
  };
  owner?.push(stop);
  run();
  return stop;
}

/** Run fn when the screen (or the part of it) this was made in goes away. */
export function onCleanup(fn: () => void) { owner?.push(fn); }

/** Build something whose effects can all be stopped at once (a screen, a Sheet). */
export function root<T>(fn: (dispose: () => void) => T): T {
  const mine: (() => void)[] = [];
  const prevOwner = owner, prev = current;
  owner = mine; current = null;
  const dispose = () => { for (const s of mine.splice(0)) s(); };
  try { return fn(dispose); } finally { owner = prevOwner; current = prev; }
}

/** A value worked out from other signals, kept up to date. */
export function computed<T>(fn: () => T): () => T {
  const s = signal<T>(undefined as T);
  effect(() => s.set(fn()));
  return () => s();
}

/** Make several changes, then update the screen once. */
export function batch(fn: () => void) {
  batching++;
  try { fn(); } finally { if (!--batching) flush(); }
}

/** Read signals without the running effect remembering them. */
export function untrack<T>(fn: () => T): T {
  const prev = current;
  current = null;
  try { return fn(); } finally { current = prev; }
}
