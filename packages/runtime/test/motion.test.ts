// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { compile } from "@glide-dev/flash";
import * as $ from "../src/index";

function run(src: string) {
  const r = compile(src);
  if (!r.code) throw new Error(r.problems.map((p) => p.message).join("\n"));
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  const app = $.start(phone, new Function("$", r.code)($));
  return { phone, app };
}
const FLIP = 'Card {flip}\n  Card\n    Title("Front")\n  Card\n    Title("Back")';

describe("Motion in the runtime", () => {
  it("Card {flip} turns over when tapped, and only the side you see can be reached", () => {
    const { phone } = run(FLIP);
    const card = phone.querySelector<HTMLElement>(".g-flip")!;
    const [front, back] = [...phone.querySelectorAll<HTMLElement>(".g-flip-inner > .g-card")];
    expect(card.getAttribute("role")).toBe("button");
    expect(card.getAttribute("aria-pressed")).toBe("false");
    expect(back!.inert).toBe(true);
    card.click();
    expect(card.classList.contains("g-flipped")).toBe(true);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect([front!.inert, back!.inert]).toEqual([true, false]);
    card.click();
    expect(card.classList.contains("g-flipped")).toBe(false);
  });
  it("Card {flip} turns over with the keyboard too", () => {
    const card = run(FLIP).phone.querySelector<HTMLElement>(".g-flip")!;
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(card.classList.contains("g-flipped")).toBe(true);
  });
  it("typing in a box or flicking a switch on a Card {flip} doesn't turn it over", () => {
    const { phone } = run('name is ""\non is false\nCard {flip}\n  Card\n    Input(name, hint: "Name")\n    Toggle(on, "Dark")\n  Card\n    Title("Back")');
    const card = phone.querySelector<HTMLElement>(".g-flip")!;
    const box = phone.querySelector<HTMLInputElement>(".g-flip input:not([type=checkbox])")!;
    box.click();
    box.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    phone.querySelector<HTMLElement>(".g-toggle-row")!.click();
    expect(card.classList.contains("g-flipped")).toBe(false);
    card.click();
    expect(card.classList.contains("g-flipped")).toBe(true);
  });
  it("layout: site: each part of a page waits below, then glides in when it scrolls into view", () => {
    const seen: Element[] = []; let report: (all: { isIntersecting: boolean; target: Element }[]) => void = () => {};
    (globalThis as any).IntersectionObserver = class { constructor(cb: any) { report = cb; } observe(e: Element) { seen.push(e); } unobserve() {} };
    document.documentElement.dataset.layout = "site";
    try {
      const { phone } = run('Screen(Home)\n  Title("Hi") {huge}\n  Card\n    Text("More")');
      const parts = [...phone.querySelectorAll<HTMLElement>(".g-screen > *")];
      expect(parts.every((p) => p.classList.contains("g-reveal"))).toBe(true);
      report([{ isIntersecting: true, target: parts[0]! }]);
      expect(parts.map((p) => p.classList.contains("g-shown"))).toEqual([true, false]);
    } finally { delete document.documentElement.dataset.layout; delete (globalThis as any).IntersectionObserver; }
  });
  it("{tilt} leans toward the pointer and settles when it leaves", () => {
    const card = run('Card {tilt}\n  Title("Tilt")').phone.querySelector<HTMLElement>(".g-tilt")!;
    card.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} });
    card.dispatchEvent(new MouseEvent("pointermove", { clientX: 100, clientY: 0 }));
    expect(card.style.getPropertyValue("--g-ry")).toBe("7.00deg");
    expect(card.style.getPropertyValue("--g-rx")).toBe("6.00deg");
    card.dispatchEvent(new MouseEvent("pointerleave"));
    expect(card.style.getPropertyValue("--g-ry")).toBe("");
  });
  it("{animate: fade, on: scroll} plays right away where scrolling can't be watched", () =>
    expect(run('Text("Hi") {animate: fade, on: scroll}').phone.querySelector(".g-on-scroll")!.classList.contains("g-in")).toBe(true));
  it("List(…, swipe) becomes slides you can reach with the keyboard", () => {
    const ul = run('List(swipe)\n  Text("One")\n  Text("Two")').phone.querySelector<HTMLElement>(".g-list")!;
    expect(ul.classList.contains("g-swipe")).toBe(true);
    expect(ul.tabIndex).toBe(0);
    expect(ul.querySelectorAll("li")).toHaveLength(2);
  });
});

describe("Several apps on one page", () => {
  it("each app keeps its own screen, and Nav moves only its own app", () => {
    const src = 'Screen(Home)\n  Title("Home")\nScreen(Saved)\n  Title("Saved")\nNav\n  Home → /\n  Saved → /saved';
    const make = () => { const r = compile(src); return new Function("$", r.code!)($); };
    const a = document.createElement("div"), b = document.createElement("div");
    document.body.replaceChildren(a, b);
    const appA = $.start(a, make()), appB = $.start(b, make());
    a.querySelector<HTMLElement>('[aria-label="Saved"]')!.click();
    expect(appA.screen()).toBe("Saved");
    expect(appB.screen()).toBe("Home");
    expect(b.textContent).toContain("Home");
  });
});

describe("Loader", () => {
  it("shows its words beside a round spinner, and screen readers hear them", () => {
    const l = run('Loader("Loading your apps…")').phone.querySelector<HTMLElement>(".g-loader")!;
    expect(l.textContent).toBe("Loading your apps…");
    expect(l.getAttribute("role")).toBe("status");
    expect(l.querySelector(".g-loader-spin")!.getAttribute("aria-hidden")).toBe("true");
  });
});
