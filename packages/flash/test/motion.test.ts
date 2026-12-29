import { describe, it, expect } from "vitest";
import { check, compile } from "../src/index";
import motion from "../examples/motion.glide?raw";

const all = (src: string) => check(src).problems.map((p) => `${p.level}: ${p.message}`);
const js = (src: string) => compile(src).code ?? "";

describe("Motion: Flash understands the words", () => {
  it("the Motion sample has no problems", () => expect(all(motion)).toEqual([]));
  it("{tilt} and {depth} become classes", () => {
    expect(js('Card {tilt}\n  Title("A")')).toContain('"g-tilt"');
    expect(js('Card {depth}\n  Title("A")')).toContain('"g-depth"');
  });
  it("{hover: lift} and {tap: none} become classes", () => {
    const out = js('Card {hover: lift, tap: none} → back\n  Title("A")');
    expect(out).toContain('"g-hover-lift"');
    expect(out).toContain('"g-tap-none"');
  });
  it("{animate: fade, on: scroll} waits for scrolling", () => {
    const out = js('Text("Hi") {animate: fade, on: scroll}');
    expect(out).toContain('"g-animate-fade"');
    expect(out).toContain('"g-on-scroll"');
  });
  it("Card {flip} builds a Flip", () => expect(js('Card {flip}\n  Card\n    Text("front")\n  Card\n    Text("back")')).toContain("$.Flip("));
  it("List(each …, swipe) builds slides", () => expect(js('apps is Data("https://example.com/apps")\nList(each app in apps, swipe)\n  Title(app.name)')).toMatch(/\$\.List\(.*, true\)/s));
});

describe("Motion: mistakes in plain English", () => {
  it("a misspelled hover word suggests the right one", () =>
    expect(all('Card {hover: lfit}\n  Title("A")')).toEqual([`error: Line 1: I don't know "hover:" with "lfit". Did you mean lift? Use lift, glow or none.`]));
  it("an unknown { } setting lists the ones there are", () =>
    expect(all('Card {wobble: lift}\n  Title("A")')[0]).toContain("Use size:, space:, move:, animate:, hover:, tap: or on:"));
  it("on: scroll without an animation explains why", () =>
    expect(all('Text("Hi") {on: scroll}')).toEqual([`error: Line 1: on: scroll says when an animation plays, so it needs one. Write {animate: fade, on: scroll}.`]));
  it("flip on something that isn't a Card is a friendly note", () =>
    expect(all('Text("Hi") {flip}')[0]).toMatch(/^warning: .*flip turns a Card over/));
  it("a flipping Card without two Cards inside gets a note", () =>
    expect(all('Card {flip}\n  Title("Only one side")')).toEqual([`warning: Line 1: A Card with {flip} needs two Cards inside it: the front first, then the back.`]));
  it("a misspelled motion word suggests the right one", () =>
    expect(all('Card {tlit}\n  Title("A")')[0]).toContain("Did you mean tilt?"));
});

import { components, more, motions, threeD } from "../examples/gallery";
describe("Sandbox's Components page: every tile's code is clean", () => {
  it("there is a tile for each of the 15 components", () => expect(components.map((t) => t.name)).toHaveLength(15));
  for (const t of [...components, ...more, ...motions, ...threeD])
    it(`${t.name} compiles with no problems`, () => expect(all(t.code)).toEqual([]));
});
