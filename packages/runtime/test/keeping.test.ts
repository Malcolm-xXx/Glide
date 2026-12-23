// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as $ from "../src/index";
import { root } from "../src/signals";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 23, 10, 0));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("remember", () => {
  it("is still there the next time", () => {
    $.remember("best", () => 0).set(12);
    expect($.remember("best", () => 0)()).toBe(12);
  });
  it("each day: the same all day, back to the start tomorrow", () => {
    $.remember("cups", () => 0, true).set(5);
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    expect($.remember("cups", () => 0, true)()).toBe(5);
    vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
    expect($.remember("cups", () => 0, true)()).toBe(0);
  });
  it("each day: starts again at midnight with the app open", async () => {
    vi.resetModules(); // a phone where the app was just opened
    const fresh = await import("../src/app"), cups = fresh.remember("cups", () => 0, true); cups.set(5);
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 50)); vi.advanceTimersByTime(40_000);
    expect(cups()).toBe(0);
  });
  it("broken or different kept words just start again", () => {
    kept.set("glide-kept-a", "{oops"); kept.set("glide-kept-b", '{"is":3}');
    expect($.remember("a", () => 1)()).toBe(1);
    expect($.remember("b", () => [] as unknown[])()).toEqual([]);
  });
});
describe("lists", () => {
  it("adds, changes and deletes rows, and keeps them", () => {
    const l = $.remember("l", () => [] as Record<string, unknown>[]);
    $.addTo(l, { text: "milk" }); $.addTo(l, { text: "eggs" }); $.addTo(l, { text: "first" }, true);
    expect(l().map((x) => x.text)).toEqual(["first", "milk", "eggs"]);
    $.changeIn(l, l()[1]!.id, { done: true });
    $.deleteFrom(l, undefined, { done: true });
    $.deleteFrom(l, l()[0]!.id);
    expect($.remember("l", () => [] as Record<string, unknown>[])().map((x) => x.text)).toEqual(["eggs"]);
  });
});
describe("Random, money, clock", () => {
  it("stays inside both ends and reaches them", () => {
    const seen = new Set(Array.from({ length: 600 }, () => $.random(1, 6)));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(["a", "b"]).toContain($.random("a", "b"));
    expect($.random([])).toBe("");
  });
  it("writes money and clocks", () => {
    expect([$.money(1250), $.money(10 / 3), $.money(""), $.money("x")]).toEqual(["1,250.00", "3.33", "", "x"]);
    expect([$.clock(1500), $.clock(5), $.clock(3661), $.clock(-2)]).toEqual(["25:00", "0:05", "1:01:01", "0:00"]);
  });
});
describe("Every", () => {
  const hide = (v: boolean) => { Object.defineProperty(document, "hidden", { value: v, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); };
  it("counts down, stops when its if says so, and stops with its screen", () => {
    const left = $.signal(5); let stop = () => {};
    root((d) => { stop = d; $.when(() => $.more(left(), 2), () => [$.Every(() => "1 second", () => left.set(left() - 1))]); });
    vi.advanceTimersByTime(2100); expect(left()).toBe(3);
    vi.advanceTimersByTime(5000); expect(left()).toBe(2);
    left.set(9); vi.advanceTimersByTime(1300); expect(left()).toBe(8);
    stop(); vi.advanceTimersByTime(5000); expect(left()).toBe(8);
  });
  it("catches up after the phone slept", () => {
    const left = $.signal(100);
    root(() => $.Every(() => "1 second", () => left.set(left() - 1)));
    vi.setSystemTime(Date.now() + 30_000); hide(false);
    expect(left()).toBe(70);
  });
  it("a quick one waits while hidden", () => {
    const n = $.signal(0);
    root(() => $.Every(() => 0.1, () => n.set(n() + 1)));
    vi.advanceTimersByTime(500); const was = n(); expect(was).toBeGreaterThanOrEqual(4);
    hide(true); vi.advanceTimersByTime(2000); expect(n()).toBe(was); hide(false);
  });
});
describe("if", () => {
  it("only a new answer builds its part again", () => {
    const n = $.signal(1); let built = 0;
    root(() => $.when(() => $.more(n(), 0), () => { built++; return []; }));
    n.set(2); n.set(3); expect(built).toBe(1);
  });
});
