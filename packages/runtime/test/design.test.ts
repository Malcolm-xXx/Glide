import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { iconFor, sizeWords, colorNames } from "../src/index";

const tokens = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");

describe("Fluid design tokens", () => {
  it("has the brand teal #00C9A7", () => expect(tokens).toContain("#00C9A7"));
  it("never uses pure black #000000 as a background", () => expect(tokens).not.toMatch(/--g-bg:\s*#000000/i));
  it("has a dark theme and a light theme", () => {
    expect(tokens).toContain('[data-theme="dark"]');
    expect(tokens).toContain('[data-theme="light"]');
  });
  it("has a theme that follows the device (auto)", () => expect(tokens).toContain('[data-theme="auto"]'));
  for (const [word, px] of Object.entries(sizeWords)) {
    it(`size word "${word}" means ${px}`, () => expect(tokens).toMatch(new RegExp(`--g-${word}:\\s*${px}px`)));
  }
  for (const name of colorNames) {
    it(`color word "${name}" exists`, () => expect(tokens).toMatch(new RegExp(`--g-${name}:\\s*#`)));
  }
});

describe("Nav picks icons from words", () => {
  it("Home gets a house", () => expect(iconFor("Home").kind).toBe("icon"));
  it("Profile gets a person", () => expect(iconFor("Profile").html).toContain("circle"));
  it("Apps gets a grid", () => expect(iconFor("Apps").html).toContain("rect"));
  it("an unknown word falls back to its first letter", () => {
    const r = iconFor("Zebra");
    expect(r.kind).toBe("letter");
    expect(r.html).toContain("Z");
  });
});
