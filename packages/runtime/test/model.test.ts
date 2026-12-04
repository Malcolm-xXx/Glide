// @vitest-environment jsdom
// Model: the test runner can't draw 3D, so we stand in for three.js and check what Glide asks of it.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { compile } from "@glide-dev/flash";
import * as $ from "../src/index";

const three = vi.hoisted(() => ({ show: vi.fn(), stop: vi.fn(), done: undefined as undefined | ((p?: string) => void) }));
vi.mock("@glide-dev/3d", () => ({
  show: (host: HTMLElement, spec: unknown, o: { calm: boolean; done: (p?: string) => void }) => {
    three.show(spec, o.calm); three.done = o.done; return three.stop;
  },
}));

function run(src: string) {
  const r = compile(src);
  if (!r.code) throw new Error(r.problems.map((p) => p.message).join("\n"));
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  return { phone, app: $.start(phone, new Function("$", r.code)($)), model: () => phone.querySelector<HTMLElement>(".g-model")! };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const gem = 'Model("models/gem.glb", about: "The Glide gem") {spin}';

/** Pretend this device can (or can't) draw 3D. */
function webgl(on: boolean) {
  if (on) {
    vi.stubGlobal("WebGLRenderingContext", class {});
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as RenderingContext);
  } else vi.unstubAllGlobals();
}
beforeEach(() => { three.show.mockClear(); three.stop.mockClear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Model on a device that can draw 3D", () => {
  beforeEach(() => webgl(true));
  it("asks the 3D part to show the file, spinning", async () => {
    run(gem); await settle();
    expect(three.show).toHaveBeenCalledWith({ models: [{ src: "models/gem.glb", spin: false, scale: 1 }], camera: { kind: "orbit", spin: true } }, false);
  });
  it("without {spin} it stays still until you drag it", async () => {
    run('Model("models/gem.glb", about: "x")'); await settle();
    expect(three.show).toHaveBeenCalledWith(expect.objectContaining({ camera: { kind: "orbit", spin: false } }), false);
  });
  it("tells three.js when the phone asks for less motion", async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduce") })) as typeof window.matchMedia;
    run(gem); await settle();
    expect(three.show).toHaveBeenCalledWith(expect.anything(), true);
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
  });
  it("shows a spinner while loading, then just the model", async () => {
    const m = run(gem).model;
    expect(m().querySelector(".g-loader-spin")).not.toBeNull();
    await settle(); three.done!();
    expect(m().classList.contains("g-model-loading")).toBe(false);
    expect(m().querySelector(".g-model-note")!.textContent).toBe("");
  });
  it("a file that won't load says so in plain English", async () => {
    const m = run(gem).model;
    await settle(); three.done!("I couldn't load models/gem.glb");
    expect(m().textContent).toBe("I couldn't load models/gem.glb");
  });
  it("leaving the screen stops the 3D and frees its memory", async () => {
    const a = run('Screen(Home)\n  ' + gem + '\n  Button("Away") → /other\nScreen(Other)\n  Title("Other")');
    await settle();
    [...a.phone.querySelectorAll("button")].find((b) => b.textContent === "Away")!.click();
    expect(three.stop).toHaveBeenCalled();
  });
  it("people who can't see it hear the about: words", () =>
    expect(run(gem).model().getAttribute("aria-label")).toBe("The Glide gem"));
  it("{large} makes it taller", () =>
    expect(run('Model("models/gem.glb", about: "x") {large}').model().style.fontSize).toBe("var(--g-large)"));
});

describe("Scene", () => {
  beforeEach(() => webgl(true));
  const space = 'Scene(about: "Earth and its Moon") {large}\n  Model("models/planet.glb") {spin}\n  Model("models/moon.glb") {small}\n  Light(sun) {#FFB340}\n  Camera(still) {spin}';
  it("sends every Model, the Light and the Camera to three.js", async () => {
    run(space); await settle();
    expect(three.show).toHaveBeenCalledWith({
      models: [{ src: "models/planet.glb", spin: true, scale: 1 }, { src: "models/moon.glb", spin: false, scale: 0.5 }],
      light: { kind: "sun", color: "#FFB340" },
      camera: { kind: "still", spin: true },
    }, false);
  });
  it("with no Light or Camera, three.js uses its soft light and the orbit camera", async () => {
    run('Scene(about: "x")\n  Model("a.glb")'); await settle();
    expect(three.show).toHaveBeenCalledWith({ models: [{ src: "a.glb", spin: false, scale: 1 }], light: undefined, camera: undefined }, false);
  });
  it("Camera(still) lets the page scroll past it", () =>
    expect(run(space).model().classList.contains("g-model-still")).toBe(true));
  it("people who can't see it hear the Scene's about: words", () =>
    expect(run(space).model().getAttribute("aria-label")).toBe("Earth and its Moon"));
  it("without one, the Models' own about: words are joined", () =>
    expect(run('Scene\n  Model("a.glb", about: "A planet")\n  Model("b.glb", about: "A moon")').model().getAttribute("aria-label")).toBe("A 3D scene: A planet, A moon"));
  it("a color word on the Light becomes the real color", async () => {
    document.documentElement.style.setProperty("--g-amber", "#FFB340");
    run('Scene(about: "x")\n  Model("a.glb")\n  Light(soft) {amber}'); await settle();
    expect(three.show).toHaveBeenCalledWith(expect.objectContaining({ light: { kind: "soft", color: "#FFB340" } }), false);
  });
});

describe("Model on a device that can't draw 3D", () => {
  it("shows the about: words instead, and never downloads three.js", async () => {
    webgl(false);
    const m = run(gem).model;
    await settle();
    expect(m().textContent).toBe("The Glide gem");
    expect(run('Scene(about: "Earth and its Moon")\n  Model("a.glb")').model().textContent).toBe("Earth and its Moon");
    expect(m().classList.contains("g-model-flat")).toBe(true);
    expect(three.show).not.toHaveBeenCalled();
  });
});
