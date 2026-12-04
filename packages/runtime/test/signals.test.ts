import { describe, it, expect } from "vitest";
import { signal, effect, computed, batch, root } from "../src/signals";

describe("Signals: update only what changed", () => {
  it("a signal holds a value and can change", () => {
    const count = signal(0);
    count.set(5);
    expect(count()).toBe(5);
  });
  it("an effect runs again when a value it read changes", () => {
    const count = signal(0), seen: number[] = [];
    effect(() => seen.push(count()));
    count.set(1); count.set(2);
    expect(seen).toEqual([0, 1, 2]);
  });
  it("setting the same value again does nothing", () => {
    const name = signal("Ada");
    let runs = 0;
    effect(() => { name(); runs++; });
    name.set("Ada");
    expect(runs).toBe(1);
  });
  it("an effect ignores values it didn't read", () => {
    const a = signal(1), b = signal(1);
    let runs = 0;
    effect(() => { a(); runs++; });
    b.set(2);
    expect(runs).toBe(1);
  });
  it("computed values stay up to date", () => {
    const price = signal(2), qty = signal(3);
    const total = computed(() => price() * qty());
    qty.set(4);
    expect(total()).toBe(8);
  });
  it("batch makes several changes but updates once", () => {
    const a = signal(1), b = signal(1);
    let runs = 0;
    effect(() => { a(); b(); runs++; });
    batch(() => { a.set(2); b.set(2); });
    expect(runs).toBe(2);
  });
  it("a stopped screen stops all its effects", () => {
    const count = signal(0), seen: number[] = [];
    root((dispose) => { effect(() => seen.push(count())); dispose(); });
    count.set(1);
    expect(seen).toEqual([0]);
  });
  it("effects inside an effect are rebuilt, not piled up", () => {
    const outer = signal(0), inner = signal(0);
    let innerRuns = 0;
    effect(() => { outer(); effect(() => { inner(); innerRuns++; }); });
    outer.set(1); // rebuilds the inner effect once
    innerRuns = 0;
    inner.set(1);
    expect(innerRuns).toBe(1);
  });
});
