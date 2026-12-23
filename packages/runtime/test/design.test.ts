import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { iconFor, sizeWords, colorNames } from "../src/index";

const tokens = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");

describe("Meter in a row", () => {
  const fluid = readFileSync(new URL("../src/fluid.css", import.meta.url), "utf8");
  it("fills the room beside its label, so rating bars have width", () => expect(fluid).toMatch(/\.g-across > \.g-meter \{ flex: 1 1 auto;/));
});

describe("a website on a phone", () => {
  const phone = readFileSync(new URL("../src/fluid.css", import.meta.url), "utf8").split("/* layout: site on a phone:")[1] ?? "";
  it("a phone in a colored Card goes under the words, never on top of them", () => {
    expect(phone).toMatch(/> :not\(\.g-phone\) \{ flex: 1 1 100%; \}/);
    expect(phone).toMatch(/> \.g-phone \{ margin-inline: auto; \}/);
  });
  it("a Button in the top bar doesn't cover the links", () => expect(phone).toMatch(/> \.g-nav-end \{ position: static;/));
});

describe("Card {side} on a phone", () => {
  const fluid = readFileSync(new URL("../src/fluid.css", import.meta.url), "utf8");
  it("keeps the menu away until its bar is tapped, so the page shows first", () => expect(fluid).toMatch(/:not\(\.g-side-on, \.g-side-off\):has\(> \.g-side-close\) \{ display: none !important; \}/));
  it("has no bar on a wide window", () => expect(fluid).toMatch(/^\.g-side-open, \.g-side-close \{ display: none; \}/m));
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
  it("Comments gets the same bubble as Chat", () => expect(iconFor("Comments").html).toBe(iconFor("Chat").html));
  it("Ranking gets a trophy and Store a shop front", () => { expect(iconFor("Ranking").kind).toBe("icon"); expect(iconFor("Store").html).not.toBe(iconFor("Apps").html); });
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

describe("the design's sizes in an app", () => {
  const fluid = readFileSync(new URL("../src/fluid.css", import.meta.url), "utf8");
  it("a small Button is a 32px pill in 13px words, outlined in the accent color with ghost", () => {
    expect(fluid).toMatch(/\.g-button\.g-compact \{[^}]*min-height: 32px;[^}]*font-size: 13px;/);
    expect(fluid).toMatch(/\.g-button\.g-compact\.g-ghost \{[^}]*color-mix\(in srgb, var\(--g-accent\) 55%/);
  });
  it("on a wide window a huge Title is 40px and tiles show four across", () => {
    expect(fluid).toContain('[data-layout="app"] #app .g-title[style*="--g-huge"] { font-size: 40px !important; }');
    expect(fluid).toContain("calc((100% - 3 * var(--g-space-3)) / 4)");
  });
  it("tiles snap to the page edge, so the first lines up with the titles", () => expect(fluid).toContain(".g-list.g-swipe.g-tiles { scroll-padding-inline: var(--g-space-4); }"));
  it("a story first in columns takes two thirds; a wide glass Card in a row keeps to 300px", () => {
    expect(fluid).toContain(".g-card.g-columns:has(> .g-card.g-story:first-child) { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);");
    expect(fluid).toContain(".g-card.g-across > .g-card.g-wide:not(.g-clear) { flex: 0 1 300px;");
  });
  it("beside an Image, a clear Card with a Title takes the room left", () => expect(fluid).toMatch(/\.g-across:is\(:has\(> \.g-image\)[^{]*\.g-badge\.g-initials\)\) > \.g-card\.g-clear:not\(\.g-across\):has\(> \.g-title[^{]*\{ flex: 1 1 0;/));
  it("a popup groups its List on one glass panel, with a 17px heading", () => {
    expect(fluid).toContain(".g-sheet.g-popup > .g-title:not([style]) { font-size: 17px; }");
    expect(fluid).toMatch(/\.g-sheet\.g-popup > \.g-list \{ background: rgba\(255,255,255,\.045\);/);
  });
  it("small pills stay 32px in a row; chart rows are snug; tiles have a 60px icon; dark teal words are lighter", () => {
    expect(fluid).toContain(".g-across > .g-button.g-compact, .g-across > [data-when] > .g-button.g-compact { min-height: 32px;");
    expect(fluid).toMatch(/\.g-card\.g-across:not\(\.g-clear\):has\(> \.g-title\.g-outline[^{]*\{ padding: 10px 12px; \}/);
    expect(fluid).toContain(".g-list.g-swipe.g-tiles .g-card > .g-image.g-icon:not([style]) { width: 60px; height: 60px; }");
    expect(tokens).toContain("--g-teal-ink:  #5CF2D6;");
    expect(fluid).toContain(".g-text.g-live::before");
  });
  it("an app's page: glass pills in its header, a 13px receipt, thin rating bars, and 1024 wide for two columns", () => {
    expect(fluid).toMatch(/\.g-card\.g-orb > \.g-card\.g-across\.g-clear > \.g-badge[^{]*\{ padding: 5px 10px;/);
    expect(fluid).toContain(".g-card.g-receipt { padding: 14px 14px 16px; font-size: 13px; }");
    expect(fluid).toMatch(/:not\(:has\(> :not\(\.g-meter, \[data-when\]\)\)\) > \.g-meter \{ height: 5px; \}/);
    expect(fluid).toContain(".g-flip-inner > .g-card.g-across { align-items: center; }");
    expect(fluid).toMatch(/\.g-screen:has\(> \.g-card\.g-columns[^{]*\{ --g-page: 1024px; \}/);
  });
  it("whole pictures in tiles keep their own width on a wide window", () => expect(fluid).toMatch(/\.g-tiles > li:not\(\[data-each\]\):has\(> \.g-image\.g-whole\)[^{]*\{ flex: 0 0 auto;/));
  it("an Input {wide} in a row is a 300px search box at its end", () => expect(fluid).toContain(".g-card.g-across > .g-input.g-wide { flex: 0 1 300px;"));
});
