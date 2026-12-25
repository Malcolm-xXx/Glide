// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { compile } from "@glide-dev/flash";
import * as $ from "../src/index";

function run(src: string) {
  const r = compile(src);
  if (!r.code) throw new Error(r.problems.map((p) => p.message).join("\n"));
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  $.start(phone, new Function("$", r.code)($));
  return phone;
}
const errors = (src: string) => compile(src).problems.filter((p) => p.level === "error").map((p) => p.message);
const tick = () => new Promise((r) => setTimeout(r, 0));
const WEATHER = 'Part(Weather, city, sky)\n  Card {blue}\n    Title(city) {large}\n    Text("Today: " sky) {gray}\n';

describe("Your own parts: Part(Name, …)", () => {
  it("Weather(\"Lagos\", \"Sunny\") becomes the lines it's made of, with its names filled in", () => {
    const phone = run(WEATHER + 'Screen(Home)\n  Weather("Lagos", "Sunny")\n  Weather(sky: "Rain", city: "Oslo")');
    const cards = phone.querySelectorAll(".g-card");
    expect(cards).toHaveLength(2);
    expect(cards[0]!.textContent).toBe("LagosToday: Sunny");
    expect(cards[1]!.textContent).toBe("OsloToday: Rain");
  });
  it("a part given a value's name follows it, and can change it", () => {
    const phone = run('count is 2\nPart(Counter, n)\n  Card\n    Text("Count: " n)\n    Button("Add") → n is n + 1\nScreen(Home)\n  Counter(count)\n  Text("Outside: " count)');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(phone.textContent).toContain("Count: 3");
    expect(phone.textContent).toContain("Outside: 3");
  });
  it("works in a List, with the row's fields", () => {
    const phone = run('pets is Data("pets.json")\nPart(PetCard, pet)\n  Card\n    Title(pet.name)\nScreen(Home)\n  List(each p in pets)\n    PetCard(p)');
    expect(phone.querySelector(".g-list, .g-loader")).not.toBeNull();
  });
  it("{ }, → and if on a use go onto the part", () => {
    const phone = run('show is false\nPart(Hello)\n  Button("Hi")\nScreen(Home)\n  Hello {ghost} → Toast("Hello back")\n  Hello if show');
    const buttons = phone.querySelectorAll(".g-button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.className).toContain("ghost");
  });
  it("parts can use other parts", () => {
    const phone = run('Part(Inner, w)\n  Text(w)\nPart(Outer, w)\n  Card\n    Inner(w)\n    Inner("and more")\nScreen(Home)\n  Outer("Hi")');
    expect(phone.querySelector(".g-card")!.textContent).toBe("Hiand more");
  });
  it("explains mistakes in plain English", () => {
    expect(errors(WEATHER + 'Weather("Lagos")')[0]).toMatch(/Weather needs a sky, like Weather\(city, sky\)/);
    expect(errors(WEATHER + 'Weather("A", "B", "C")')[0]).toMatch(/Weather takes 2 values: city and sky, but this gives it 3/);
    expect(errors('Part(Card, x)\n  Text(x)')[0]).toMatch(/Card is already one of Glide's own parts/);
    expect(errors('Part(Loop)\n  Loop\nLoop')[0]).toMatch(/Loop keeps using itself/);
    expect(errors('Card\n  Part(Inside)\n    Text("x")')[0]).toMatch(/goes at the start of a line on its own/);
    expect(errors('Forecast("Lagos")')[0]).toMatch(/To make your own, write Part\(Forecast, …\)/);
  });
});

describe("Image light:", () => {
  it("shows the light picture by day, and follows the device when it changes", async () => {
    const before = window.matchMedia;
    let tell: (x: { matches: boolean }) => void = () => {};
    window.matchMedia = ((q: string) => ({ matches: q.includes("light"), addEventListener: (_: string, f: typeof tell) => { tell = f; } })) as unknown as typeof window.matchMedia;
    document.documentElement.dataset.theme = "auto";
    vi.resetModules();
    const { Image } = await import("../src/app");
    const pic = Image(() => "home.jpg", () => "Home", false, {}, () => "home-light.jpg") as HTMLImageElement;
    const plain = Image(() => "home.jpg", () => "Home", false, {}) as HTMLImageElement;
    expect(pic.getAttribute("src")).toBe("home-light.jpg");
    expect(plain.getAttribute("src")).toBe("home.jpg");
    tell({ matches: false });
    expect(pic.getAttribute("src")).toBe("home.jpg");
    window.matchMedia = before;
    delete document.documentElement.dataset.theme;
  });
});

describe("Plugin actions: Action(Name, from: \"….js\")", () => {
  const ACTION = 'Action(Cheer, from: "plugins/cheer/cheer.js")\n';
  it("→ Cheer calls the plugin's function with what was given, and its words show in a Toast", async () => {
    const fn = vi.fn(async (_a: unknown, _b: unknown) => "Hooray!");
    $.addAction("Cheer", fn);
    const phone = run(ACTION + 'name is "Ray"\nButton("Go") → Cheer(name, loud: true)');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick();
    expect(fn).toHaveBeenCalledWith("Ray", { loud: true });
    expect(document.body.textContent).toContain("Hooray!");
  });
  it("the chain waits for it, and catch: runs if it fails", async () => {
    $.addAction("Cheer", async () => { throw new Error("no"); });
    const phone = run(ACTION + 'Button("Go") → Cheer then: Toast("done") catch: Toast("It didn\'t work")');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick();
    expect(document.body.textContent).toContain("It didn't work");
  });
  it("→ mood is Cheer keeps the plugin's answer, and the rest of the chain can use it", async () => {
    const fn = vi.fn(async (who?: unknown) => ({ words: `Go ${who ?? "team"}` }));
    $.addAction("Cheer", fn);
    const phone = run(ACTION + 'mood is ""\nText(mood.words)\nButton("Go") → mood is Cheer then: Toast(mood.words "!")\nButton("Ray") → mood is Cheer("Ray")');
    const [go, ray] = [...phone.querySelectorAll<HTMLElement>(".g-button")];
    go!.click(); await tick(); await tick();
    expect(phone.querySelector(".g-text")!.textContent).toBe("Go team");
    expect(document.body.textContent).toContain("Go team!");
    ray!.click(); await tick(); await tick();
    expect(phone.querySelector(".g-text")!.textContent).toBe("Go Ray");
  });
  it("closed without an answer: the value stays, and nothing after it runs", async () => {
    $.addAction("Cheer", async () => undefined);
    const phone = run(ACTION + 'mood is "calm"\nText(mood)\nButton("Go") → mood is Cheer then: Toast("Never said") catch: Toast("Nor this")');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick();
    expect(phone.querySelector(".g-text")!.textContent).toBe("calm");
    expect(document.body.textContent).not.toMatch(/Never said|Nor this/);
  });
  it("asking an empty value for a part that JavaScript also has a word for gives nothing", () => {
    const phone = run('place is empty\nspot is ""\nLink("Map", to: place.map)\nLink("Open", to: spot.link)\nText(place.filter "none")');
    expect([...phone.querySelectorAll<HTMLElement>(".g-link")].map((l) => l.hidden)).toEqual([true, true]);
    expect(phone.querySelector(".g-text")!.textContent).toBe("none");
  });
  it("a label is still a label, and a plugin that isn't there says how to add it", () => {
    const phone = run('tab is Home\nText(tab)\nButton("Go") → tab is Work');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(phone.querySelector(".g-text")!.textContent).toBe("Work");
    expect(errors('code is ""\nButton("Go") → code is Scan("x")')[0]).toMatch(/add the plugin first: glide add scan/);
    expect(errors(ACTION + 'Text(Cheer("x"))')[0]).toMatch(/keep it in a value first/);
  });
  it("a module brings in the plugin's file", () => {
    const code = compile(ACTION + 'Button("Go") → Cheer', { format: "module" }).code!;
    expect(code).toContain('import $action0 from "glide-file:plugins/cheer/cheer.js";');
    expect(code).toContain('$.addAction("Cheer", $action0);');
  });
  it("explains mistakes in plain English", () => {
    expect(errors('Action(Cheer)')[0]).toMatch(/needs the JavaScript file that does it/);
    expect(errors(ACTION + 'Cheer')[0]).toMatch(/Cheer is an action from a plugin, so it goes after →/);
  });
});

describe("Screen(Lists, in: Learn)", () => {
  it("the Nav lights up Learn while a screen that's in Learn is open", () => {
    const phone = run('Screen(Home)\n  Button("Go") → /lists\nScreen(Learn)\n  Title("All lessons")\nScreen(Lists, in: Learn)\n  Title("Lesson 5")\nNav\n  Home → /\n  Learn → /learn');
    const lit = () => [...phone.querySelectorAll(".g-nav a")].filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.getAttribute("aria-label"));
    expect(lit()).toEqual(["Home"]);
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(lit()).toEqual(["Learn"]);
  });
});

describe("Badge(name) {initials}", () => {
  it("shows a name's first letters in a round badge, beside the name in a row, hidden from screen readers", () => {
    const phone = run('Screen(Home)\n  Card {row, clear}\n    Badge("tola ade") {initials}\n    Text("tola ade")\n  Badge("Ngozi") {initials}');
    const b = [...phone.querySelectorAll(".g-initials")] as HTMLElement[];
    expect(b.map((x) => x.textContent)).toEqual(["TA", "N"]);
    expect(b[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(b[0]!.style.getPropertyValue("--g-initials-hue")).not.toBe("");
    expect(b[0]!.parentElement!.classList.contains("g-col")).toBe(false); // it sits to the side, not in the words' column
  });
});
