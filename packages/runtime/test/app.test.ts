// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { compile } from "@glide-dev/flash";
import * as $ from "../src/index";
import counter from "../../flash/examples/counter.glide?raw";
import studioHome from "../../flash/examples/studio-home.glide?raw";
import studioSettings from "../../flash/examples/studio-settings.glide?raw";
import threeScreens from "../../flash/examples/two-screens.glide?raw";

/** Compile Glide and start it in a fake phone screen. */
function run(src: string) {
  const r = compile(src, { dev: true });
  if (!r.code) throw new Error(r.problems.map((p) => p.message).join("\n"));
  const def = new Function("$", r.code)($);
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  const app = $.start(phone, def);
  const text = () => phone.textContent!.replace(/\s+/g, " ").trim();
  const tap = (label: string) => {
    const b = [...phone.querySelectorAll<HTMLElement>("button, [role=button], a, .g-row-link")].find((x) => x.textContent!.includes(label) || x.getAttribute("aria-label") === label);
    if (!b) throw new Error(`No "${label}" to tap. The screen shows: ${text()}`);
    b.click();
  };
  return { phone, app, text, tap };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => $.setFetch(async (url) => (url.endsWith("/new") ? [{ name: "Pulse" }, { name: "Drift" }] : { name: "Tidy", tagline: "Clean rooms", cover: "tidy.png", installed: false })));

describe("Running Glide: the Counter", () => {
  it("shows the starting value", () => expect(run(counter).text()).toContain("You tapped 0 times"));
  it("a Button with → count is count + 1 adds one", () => {
    const c = run(counter);
    c.tap("Add one"); c.tap("Add one");
    expect(c.text()).toContain("You tapped 2 times");
  });
  it("only the changed text updates: the same Title element stays on screen", () => {
    const c = run(counter);
    const title = c.phone.querySelector(".g-title");
    c.tap("Add one");
    expect(c.phone.querySelector(".g-title")).toBe(title);
  });
  it("if hides the Reset button until there is something to reset", () => {
    const c = run(counter);
    expect(c.text()).not.toContain("Reset");
    c.tap("Add one");
    expect(c.text()).toContain("Reset");
    c.tap("Reset");
    expect(c.text()).toContain("You tapped 0 times");
    expect(c.text()).not.toContain("Reset");
  });
  it("{huge} becomes the huge text size", () =>
    expect(run(counter).phone.querySelector<HTMLElement>(".g-title")!.style.fontSize).toBe("var(--g-huge)"));
  it("every element remembers its line, for code ↔ screen links", () =>
    expect(run(counter).phone.querySelector(".g-title")!.getAttribute("data-line")).toBe("5"));
});

describe("Running Glide: data, lists and fallbacks", () => {
  it("a Loader shows while Data loads, then the list fills in", async () => {
    const h = run(studioHome);
    expect(h.phone.querySelector(".g-loader")).not.toBeNull();
    await flush();
    expect(h.text()).toContain("Pulse");
    expect(h.text()).toContain("Drift");
    expect(h.text()).toContain("Tidy");
  });
  it("| uses the fallback while the value is missing", () => {
    const h = run(studioHome);
    expect(h.phone.querySelector("img")!.getAttribute("src")).toBe("placeholder.png");
  });
  it("a picture gets its about: text as a description", () =>
    expect(run(studioHome).phone.querySelector("img")!.getAttribute("alt")).toBe("The app's cover"));
  it("a failed Data load says so in plain English", async () => {
    $.setFetch(async () => { throw new Error("offline"); });
    const h = run('apps is Data("https://x.com/apps")\nList(each app in apps)\n  Text(app.name)');
    await flush();
    expect(h.text()).toContain("I couldn't load https://x.com/apps");
  });
});

describe("Running Glide: inputs, toggles, toasts and sheets", () => {
  it("typing in an Input updates the Title that uses it", () => {
    const s = run(studioSettings);
    expect(s.text()).toContain("Hello, friend");
    const input = s.phone.querySelector("input.g-input") as HTMLInputElement;
    input.value = "Ada";
    input.dispatchEvent(new Event("input"));
    expect(s.text()).toContain("Hello, Ada");
  });
  it("turning a Toggle on shows its Toast", () => {
    const s = run(studioSettings);
    const box = s.phone.querySelectorAll<HTMLInputElement>("input.g-toggle")[1]!;
    box.click();
    expect(s.phone.querySelector(".g-toast")!.textContent).toBe("Notifications on");
  });
  it("→ Sheet opens a drawer with the indented lines inside", () => {
    const s = run(studioSettings);
    s.tap("Open a Sheet");
    expect(s.phone.querySelector(".g-sheet")!.textContent).toContain("This is a Sheet");
  });
  it("a Button in a Sheet closes it, but a Button {stay} keeps it open for the next step", async () => {
    const s = run('sent is false\nScreen(Home)\n  Button("Sign in") → Sheet\n    Button("Email me a code") {stay} → sent is true\n    Text("Now type the code") if sent\n    Button("Done") → sent is false');
    s.tap("Sign in");
    s.tap("Email me a code");
    await new Promise((r) => setTimeout(r, 0));
    expect(s.phone.querySelector(".g-sheet")?.textContent).toContain("Now type the code");
    s.tap("Done");
    await new Promise((r) => setTimeout(r, 0));
    expect(s.phone.querySelector(".g-sheet")).toBeNull();
  });
});

describe("Running Glide: moving between screens", () => {
  const twoScreens = 'Nav(bottom, Home → /, Profile → /profile)\nScreen(Home)\n  Title("Home")\n  Button("Me") → /profile\nScreen(Profile)\n  Title("Profile")\n  Button("Back") → back';
  it("starts on the Home screen", () => expect(run(twoScreens).text()).toContain("Home"));
  it("→ /profile goes to Screen(Profile), and back comes back", () => {
    const a = run(twoScreens);
    a.tap("Me");
    expect(a.phone.querySelector(".g-title")!.textContent).toBe("Profile");
    a.tap("Back");
    expect(a.phone.querySelector(".g-title")!.textContent).toBe("Home");
  });
  it("the Nav marks the screen you're on", () => {
    const a = run(twoScreens);
    a.tap("Profile");
    expect(a.phone.querySelector('[aria-current="page"]')!.getAttribute("aria-label")).toBe("Profile");
  });
  it("a value changed on one screen shows on the next (the Three screens sample)", () => {
    const a = run(threeScreens);
    a.tap("Like it"); a.tap("Like it");
    a.tap("Saved");
    expect(a.text()).toContain("You liked it 2 times.");
  });
  it("going to a screen that doesn't exist yet explains it", () => {
    const a = run('Button("Go") → /detail');
    a.tap("Go");
    expect(a.text()).toContain("There's no Detail screen yet"); expect(a.text()).toContain("Add Screen(Detail)");
  });
});
