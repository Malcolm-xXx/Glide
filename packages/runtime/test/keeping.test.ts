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

describe("ring and number", () => {
  it("the dial fills by how much there is, and says so", () => {
    const n = $.signal(15), e = $.Meter(() => n(), () => 60, { cls: ["g-ring"] }, [document.createElement("b")]);
    const arc = e.querySelector<SVGElement>(".g-dial-arc")!;
    expect(arc.style.strokeDasharray).toBe("25 100");
    expect(e.querySelector("[role=meter]")!.getAttribute("aria-valuetext")).toBe("25%");
    expect(e.querySelector(".g-dial-in b")).toBeTruthy();
    n.set(0); expect(arc.style.opacity).toBe("0");
  });
  it("a number box takes only a number", () => {
    const v = $.signal<unknown>(""), e = $.Input(v, undefined, { cls: ["g-number"] }) as HTMLInputElement;
    for (const [typed, kept] of [["12a", "12"], ["1,250", "1250"], ["3,5", "3.5"], ["1.2.3", "1.2"]]) { e.value = typed!; e.dispatchEvent(new Event("input")); expect(v()).toBe(kept); }
  });
});

describe("games", () => {
  const start = () => { const l = $.signal<any>([]); $.addTo(l, { x: 1, y: 1 }); $.addTo(l, { x: 2, y: 5 }); return l; };
  it("changes and deletes each one that fits, together", () => {
    const l = start();
    $.changeEach(l, (r) => (r() as any).y < 5, (r) => ({ y: (r() as any).y + 1 }));
    expect(l().map((r: any) => r.y)).toEqual([2, 5]);
    $.deleteEach(l, (r) => (r() as any).y === 5);
    expect(l()).toHaveLength(1);
    expect($.any(l(), (r) => (r() as any).y === 2)).toBe(true);
    expect($.any(l(), (r) => (r() as any).y === 9)).toBe(false);
  });
  it("a row keeps its place on the screen while it changes, so it can slide", () => {
    const l = start(); let made = 0, box!: HTMLElement;
    root(() => { box = $.each(l, () => l(), (r) => { made++; return [$.place($.Text(() => (r() as any).x, {}), () => (r() as any).x, () => (r() as any).y, () => 1)]; }, false) as HTMLElement; });
    const first = box.children[0] as HTMLElement;
    $.changeEach(l, () => true, (r) => ({ y: (r() as any).y + 3 }));
    expect(box.children[0]).toBe(first);
    expect(first.style.getPropertyValue("--y")).toBe("4");
    expect(made).toBe(2);
    $.deleteEach(l, (r) => (r() as any).x === 1); expect(box.children).toHaveLength(1);
    expect(box.contains(first)).toBe(false);
  });
  it("Swipe hears a finger and the arrow keys, only its own way, and not while typing", () => {
    const n = $.signal(0); let stop!: () => void;
    root((d) => { stop = d; $.Swipe("left", () => n.set(n() + 1)); });
    const at = (t: string, x: number, y = 100) => document.dispatchEvent(Object.assign(new Event(t), { clientX: x, clientY: y }));
    at("pointerdown", 200); at("pointermove", 190); expect(n()).toBe(0);
    at("pointermove", 150); expect(n()).toBe(1); at("pointerup", 150); at("pointermove", 50); expect(n()).toBe(1);
    at("pointerdown", 50); at("pointermove", 200); expect(n()).toBe(1);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true })); expect(n()).toBe(2);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" })); expect(n()).toBe(2);
    const box = document.body.appendChild(document.createElement("input"));
    box.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); expect(n()).toBe(2);
    stop(); document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" })); expect(n()).toBe(2);
  });
  it("a tall box is a writing area", () => expect($.Input($.signal<unknown>("hi"), undefined, { cls: ["g-tall"] }).tagName).toBe("TEXTAREA"));
});
