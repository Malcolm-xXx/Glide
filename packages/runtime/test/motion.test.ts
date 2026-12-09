// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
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
  it("motion: lively: an app's pages glide in as they scroll into view too; a calm app's pages just sit there", () => {
    (globalThis as any).IntersectionObserver = class { observe() {} unobserve() {} };
    try {
      const calmParts = [...run('Screen(Home)\n  Title("Hi")').phone.querySelectorAll<HTMLElement>(".g-screen > *")];
      expect(calmParts.some((p) => p.classList.contains("g-reveal"))).toBe(false);
      document.documentElement.dataset.motion = "lively";
      const parts = [...run('Screen(Home)\n  Title("Hi")\n  Card\n    Text("More")').phone.querySelectorAll<HTMLElement>(".g-screen > *")];
      expect(parts.every((p) => p.classList.contains("g-reveal"))).toBe(true);
    } finally { delete document.documentElement.dataset.motion; delete (globalThis as any).IntersectionObserver; }
  });
  it("an app icon lends its colors to its Card, for the faint glow in a tile's corner", async () => {
    const { phone } = run('Card\n  Image("icons/orbit.png", about: "Orbit") {icon}\n  Text("Orbit Run")');
    await Promise.resolve();
    expect(phone.querySelector<HTMLElement>(".g-card")!.style.getPropertyValue("--g-icon")).toContain("icons/orbit.png");
  });
  it("layout: site: what's already in view when a page opens shows at once, without waiting for a scroll", async () => {
    (globalThis as any).IntersectionObserver = class { observe() {} unobserve() {} };
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () { return { top: 10, bottom: 200, left: 0, right: 100, width: 100, height: 190, x: 0, y: 10, toJSON() {} } as DOMRect; };
    document.documentElement.dataset.layout = "site";
    try {
      const { phone } = run('Screen(Home)\n  Title("Hi") {giant}');
      await new Promise((r) => setTimeout(r, 60));
      const part = phone.querySelector<HTMLElement>(".g-screen > .g-reveal")!;
      expect(part.classList.contains("g-shown")).toBe(true);
      expect(part.classList.contains("g-now")).toBe(true);
    } finally { Element.prototype.getBoundingClientRect = rect; delete document.documentElement.dataset.layout; delete (globalThis as any).IntersectionObserver; }
  });
  it("Slides(every: 5) fades from one Card to the next by itself, waits while the mouse is on it, and its dots jump", () => {
    vi.useFakeTimers();
    try {
      const { phone } = run('Slides(every: 5)\n  Card\n    Title("One")\n  Card\n    Title("Two")\n  Card\n    Title("Three")');
      const slides = [...phone.querySelectorAll<HTMLElement>(".g-slide")];
      const on = () => slides.findIndex((s) => s.classList.contains("g-on"));
      expect(on()).toBe(0);
      expect(slides[1]!.inert).toBe(true);
      vi.advanceTimersByTime(5300);
      expect(on()).toBe(1);
      const box = phone.querySelector<HTMLElement>(".g-slides")!;
      box.dispatchEvent(new Event("pointerenter"));
      vi.advanceTimersByTime(12000);
      expect(on()).toBe(1);
      box.dispatchEvent(new Event("pointerleave"));
      phone.querySelectorAll<HTMLElement>(".g-slides-dot")[2]!.click();
      expect(on()).toBe(2);
      expect(phone.querySelectorAll(".g-slides-dot")[2]!.getAttribute("aria-current")).toBe("true");
    } finally { vi.useRealTimers(); }
  });
  it("Slides(every: 5, at: page) keeps the slide showing in page, Steps(page, …) follow along, and setting page moves it", () => {
    vi.useFakeTimers();
    try {
      const { phone } = run('Slides(every: 5, at: page)\n  Card\n    Title("One")\n  Card\n    Title("Two")\n  Card\n    Title("Three")\nSteps(page, "Open", "Install", "Offline")\nButton("Last") → page is 3');
      const slides = [...phone.querySelectorAll<HTMLElement>(".g-slide")];
      const on = () => slides.findIndex((s) => s.classList.contains("g-on"));
      const now = () => [...phone.querySelectorAll(".g-step")].findIndex((li) => li.classList.contains("g-now"));
      expect(now()).toBe(0);
      vi.advanceTimersByTime(5300);
      expect(on()).toBe(1);
      expect(now()).toBe(1);
      phone.querySelector<HTMLElement>(".g-button")!.click();
      expect(on()).toBe(2);
      expect(now()).toBe(2);
    } finally { vi.useRealTimers(); }
  });
  it("Slides at: names a value", () => {
    const r = compile('Slides(every: 5, at: 2)\n  Card\n    Title("One")\n  Card\n    Title("Two")');
    expect(r.problems.some((p) => p.message.includes("at: names a value"))).toBe(true);
  });
  it("Slides needs two or more Cards", () => {
    const r = compile('Slides(every: 5)\n  Card\n    Title("Only one")');
    expect(r.problems.some((p) => p.message.includes("two or more Cards"))).toBe(true);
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
