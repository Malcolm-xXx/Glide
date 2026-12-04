// @vitest-environment jsdom
// The Glide pieces Drop Store needed: values passed to a screen, Choice, {row}, {icon}, tinted Cards, tiles.
import { describe, it, expect } from "vitest";
import { compile, check } from "@glide-dev/flash";
import * as $ from "../src/index";

function run(src: string) {
  const r = compile(src);
  if (!r.code) throw new Error(r.problems.map((p) => p.message).join("\n"));
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  const app = $.start(phone, new Function("$", r.code)($));
  return { phone, app };
}
const problems = (src: string) => check(src).problems.map((p) => `${p.level}: ${p.message}`);

const APPS = `apps is Data("apps.json")
Screen(Home)
  List(each app in apps)
    Card → /app[app]
      Title(app.name)
Screen(App[app])
  Title(app.name) {huge}
  Button("Back") → back`;

describe("Drop Store's Glide pieces", () => {
  it("Screen(App[app]) gets the app that was tapped, and each tap opens its own app", async () => {
    $.setFetch(async () => [{ name: "Pulse" }, { name: "Orbit" }]);
    const { phone } = run(APPS);
    await new Promise((r) => setTimeout(r, 0));
    const cards = () => [...phone.querySelectorAll<HTMLElement>(".g-card")];
    cards()[1]!.click();
    expect(phone.querySelector(".g-title")!.textContent).toBe("Orbit");
    (phone.querySelector(".g-button") as HTMLElement).click();
    cards()[0]!.click();
    expect(phone.querySelector(".g-title")!.textContent).toBe("Pulse");
  });
  it("a screen's passed value is known there and only there", () => {
    expect(problems(APPS)).toEqual([]);
    expect(problems(APPS + "\nScreen(Other)\n  Text(app.name)")[0]).toContain(`I can't find "app"`);
  });

  it("Choice picks one pill and a List shows only what matches", async () => {
    $.setFetch(async () => [{ name: "Orbit", kind: "Games" }, { name: "Pulse", kind: "Tools" }]);
    const { phone } = run(`things is Data("things.json")
Choice(kind, All, Games, Tools)
List(each x in things)
  Text(x.name) if kind is "All" or x.kind is kind`);
    await new Promise((r) => setTimeout(r, 0));
    const pills = [...phone.querySelectorAll<HTMLElement>(".g-pill")];
    const shown = () => [...phone.querySelectorAll(".g-list .g-text")].map((t) => t.textContent);
    expect(pills.map((p) => p.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
    expect(shown()).toEqual(["Orbit", "Pulse"]);
    pills[1]!.click();
    expect(pills.map((p) => p.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(shown()).toEqual(["Orbit"]);
  });
  it("Choice says what's wrong when it's missing its choices", () => {
    expect(problems("Choice(kind, All)")[0]).toContain("at least two choices");
  });

  it("Card {row} puts Titles and Texts in one middle column", () => {
    const { phone } = run('Card {row}\n  Image("i.svg", about: "Icon") {icon}\n  Title("Pulse")\n  Text("Notes")\n  Button("Get")');
    const card = phone.querySelector(".g-card.g-across")!;
    expect([...card.children].map((c) => c.className.split(" ")[0])).toEqual(["g-image", "g-col", "g-button"]);
    expect(card.querySelector(".g-col")!.children.length).toBe(2);
    expect(phone.querySelector(".g-image")!.classList.contains("g-icon")).toBe(true);
  });
  it("{icon} and {row} warn on the wrong component", () => {
    expect(problems('Text("x") {icon}')[0]).toContain("icon makes an Image");
    expect(problems('Text("x") {row}')[0]).toContain("row lays a Card");
  });
  it("a colored Card is tinted, not colored text", () => {
    const { phone } = run('Card {teal}\n  Title("Hi")');
    const card = phone.querySelector<HTMLElement>(".g-card")!;
    expect(card.classList.contains("g-tinted")).toBe(true);
    expect(card.style.getPropertyValue("--g-tint")).toBe("var(--g-teal)");
  });
  it("List(…, tiles) makes small swipe tiles", () => {
    const { phone } = run('List(tiles)\n  Text("a")\n  Text("b")');
    expect(phone.querySelector(".g-list")!.className).toBe("g-list g-swipe g-tiles");
  });
  it("the animation limit counts each screen on its own", () => {
    const two = '  Text("a") {animate: fade}\n  Text("b") {animate: pop}';
    expect(problems(`Screen(Home)\n${two}\nScreen(Other)\n${two}`)).toEqual([]);
  });
  it("Nav understands My Apps and /my-apps", () => {
    const { phone } = run('Nav\n  Home → /\n  My Apps → /my-apps\nScreen(Home)\n  Text("home")\nScreen(MyApps)\n  Text("mine")');
    const link = phone.querySelectorAll<HTMLElement>(".g-nav a")[1]!;
    expect(link.getAttribute("aria-label") ?? link.textContent).toContain("My Apps");
    link.click();
    expect(phone.querySelector(".g-text")!.textContent).toBe("mine");
  });
});
