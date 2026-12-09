import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { iconFor, sizeWords, colorNames } from "../src/index";

const tokens = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");

describe("Meter in a row", () => {
  const fluid = readFileSync(new URL("../src/fluid.css", import.meta.url), "utf8");
  it("fills the room beside its label, so rating bars have width", () => expect(fluid).toMatch(/\.g-across > \.g-meter \{ flex: 1 1 auto;/));
});

describe("Fluid design tokens", () => {
  it("has the brand teal #00C9A7", () => expect(tokens).toContain("#00C9A7"));
  it("never uses pure black #000000 as a background", () => expect(tokens).not.toMatch(/--g-bg:\s*#000000/i));
  it("has a dark theme and a light theme", () => {
    expect(tokens).toContain('[data-theme="dark"]');
    expect(tokens).toContain('[data-theme="light"]');
  });
  it("panels you read text on (Sheet, Toast) are at least 90% solid in every theme", () => {
    const alphas = [...tokens.matchAll(/--g-panel:\s*rgba\([^)]*,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(alphas.length).toBe(3); // dark, light, auto
    for (const a of alphas) expect(a).toBeGreaterThanOrEqual(0.9);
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
  it("Learn and Docs get a book", () => { expect(iconFor("Learn").kind).toBe("icon"); expect(iconFor("Docs").html).toBe(iconFor("Learn").html); });
  it("Profile gets a person", () => expect(iconFor("Profile").html).toContain("circle"));
  it("Apps gets a grid", () => expect(iconFor("Apps").html).toContain("rect"));
  it("Queue, History and Team get icons, not letters", () => expect(["Queue", "History", "Team"].map((w) => iconFor(w).kind)).toEqual(["icon", "icon", "icon"]));
  it("Overview and Log get icons, not letters", () => expect(["Overview", "Log"].map((w) => iconFor(w).kind)).toEqual(["icon", "icon"]));
  it("Builders and Users get the people icon", () => expect(["Builders", "Users"].map((w) => iconFor(w).html)).toEqual([iconFor("Team").html, iconFor("Team").html]));
  it("Reported gets a flag, not the chart Overview has", () => expect(iconFor("Reported").html).not.toBe(iconFor("Overview").html));
  it("Ads and Promotions get the megaphone", () => { expect(iconFor("Ads").html).toContain("<path"); expect(iconFor("Ads").html).toBe(iconFor("Promotions").html); expect(iconFor("Ads").html).not.toBe(iconFor("Top").html); });
  it("Ratings and Reviews get the star", () => { expect(iconFor("Ratings").html).toBe(iconFor("Top").html); expect(iconFor("Reviews").html).toBe(iconFor("Top").html); });
  it("an unknown word falls back to its first letter", () => {
    const r = iconFor("Zebra");
    expect(r.kind).toBe("letter");
    expect(r.html).toContain("Z");
  });
});
