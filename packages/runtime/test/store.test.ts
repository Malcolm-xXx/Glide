// @vitest-environment jsdom
// Store-style app pieces: values passed to a screen, Choice, {row}, {icon}, tinted Cards, tiles.
import { describe, it, expect, vi } from "vitest";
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

describe("store-style app pieces", () => {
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
  it("Card {row} keeps a Badge between the name and its Stars, and parts with if, in the middle column", () => {
    const { phone } = run('rated is 4.5\npick is true\nScreen(Home)\n  Card {row}\n    Badge("1")\n    Title("Pulse")\n    Text("Notes that save")\n    Badge("Drop pick") if pick\n    Stars(rated) if rated\n    Button("Get")\n    Badge("Added") if not pick');
    const card = phone.querySelector(".g-card.g-across")!;
    expect([...card.children].map((c) => c.className.split(" ")[0] || (c as HTMLElement).dataset.part)).toEqual(["g-badge", "g-col", "g-button", "Badge"]);
    expect(card.querySelector(".g-col")!.querySelectorAll(".g-title, .g-text, .g-badge, .g-stars").length).toBe(4);
  });
  it("Card {copy} copies the words on it, and doesn't open a Card around it", async () => {
    const { phone } = run('Screen(Home)\n  Card → /more\n    Card {code, copy}\n      Text("npm install")\n      Text("npm run dev")\nScreen(More)\n  Title("More")');
    let copied = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { copied = t; } } });
    await Promise.resolve();
    const b = phone.querySelector<HTMLButtonElement>(".g-copy .g-copy-button")!;
    expect(b.getAttribute("aria-label")).toBe("Copy");
    b.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(copied).toBe("npm install\nnpm run dev");
    expect(b.getAttribute("aria-label")).toBe("Copied");
    expect(phone.textContent).not.toContain("More");
  });
  it("Card {code} numbers and colors lines of Glide; {phone} and Cards side by side", () => {
    const { phone } = run('Card {row, clear}\n  Card {code}\n    Text("Title(\\"Water\\") {huge}")\n    Text("")\n    Text("  Card if glasses is 8")\n  Card {phone}\n    Title("Water")');
    const code = phone.querySelector(".g-card.g-code")!;
    const lines = [...code.querySelectorAll(".g-text")];
    expect(lines.length).toBe(3);
    expect(lines[0]!.textContent).toBe('Title("Water") {huge}');
    expect([...lines[0]!.querySelectorAll("[class^=g-code-]:not(.g-code-line)")].map((b) => b.className)).toEqual(["g-code-part", "g-code-text", "g-code-style"]);
    expect(lines[2]!.querySelector(".g-code-part")!.textContent).toBe("Card");
    expect(lines[2]!.querySelector(".g-code-word")!.textContent).toBe("if");
    expect(phone.querySelector(".g-across > .g-card.g-phone")).not.toBeNull();
    expect(problems('Text("x") {code}')[0]).toContain("does nothing on Text");
    expect(problems('Text("x") {phone}')[0]).toContain("Put it on a Card");
  });
  it("Run(myApp) runs the Glide typed into Input(myApp) {code}, and says what's wrong in plain English", async () => {
    const { phone } = run('myApp is ""\nScreen(Home)\n  Input(myApp) {code}\n  Run(myApp)');
    const box = phone.querySelector<HTMLTextAreaElement>("textarea.g-input.g-code")!;
    const note = () => phone.querySelector(".g-run-note")!.textContent;
    const wait = () => new Promise((r) => setTimeout(r, 400));
    await wait();
    expect(note()).toContain("Your app shows up here");
    box.value = 'Screen(Hi)\n  Title("Hello, Ada")';
    box.dispatchEvent(new Event("input"));
    await wait();
    expect(phone.querySelector(".g-run-screen .g-title")!.textContent).toBe("Hello, Ada");
    box.value = 'Screen(Hi)\n  Title("Hello, Ada"';
    box.dispatchEvent(new Event("input"));
    await wait();
    expect(phone.querySelector(".g-run")!.classList.contains("g-run-stale")).toBe(true);
    expect(note()).toMatch(/\)/);
    expect(phone.querySelector(".g-run-screen .g-title")!.textContent).toBe("Hello, Ada");
    expect(problems("Run()")[0]).toContain("Run needs the Glide to run");
  });
  it("Input(myApp) {code} colors the code and marks the mistake, and worked: keeps only code that runs", async () => {
    const { phone } = run('myApp is ""\nScreen(Home)\n  Input(myApp) {code}\n  Run(myApp, worked: goodApp)\n  Text("Good: " goodApp)');
    const box = phone.querySelector<HTMLTextAreaElement>("textarea.g-code")!, ink = phone.querySelector(".g-codebox-ink")!;
    const good = () => [...phone.querySelectorAll(".g-text")].at(-1)!.textContent;
    const type = async (v: string) => { box.value = v; box.dispatchEvent(new Event("input")); box.dispatchEvent(new Event("blur")); await new Promise((r) => setTimeout(r, 400)); };
    await type('Screen(Home)\n  Title("Hi") -- a note');
    expect([...ink.querySelectorAll(".g-codebox-row")].map((r) => r.textContent).join("\n")).toBe(box.value);
    expect(ink.querySelector(".g-code-part")!.textContent).toBe("Screen");
    expect(phone.querySelector(".g-codebox-wrong")).toBeNull();
    expect(good()).toContain('Title("Hi")');
    await type('screen(home)\n  Title("Bye")');
    expect(phone.querySelectorAll(".g-codebox-wrong").length).toBe(1);
    expect(phone.querySelector(".g-codebox-slip")!.textContent).toBe("screen");
    expect(phone.querySelector(".g-codebox-note")!.textContent).toContain("capital letter");
    expect(good()).toContain('Title("Hi")');
    expect(problems('myApp is ""\nScreen(Home)\n  Run(myApp, worked: "x")')[0]).toContain("keeps the last code that worked");
  });
  it("layout: site is a setting; anything else is explained", () => {
    expect(problems("layout: site\nScreen(Home)\n  Title(\"Hi\")").filter((p) => p.startsWith("error"))).toEqual([]);
    expect(problems("layout: web\nScreen(Home)\n  Title(\"Hi\")")[0]).toContain("layout: can be app");
  });
  it("layout: site puts the app's name at the start of a top Nav", () => {
    document.documentElement.dataset.layout = "site";
    document.title = "Glide Studio";
    const { phone } = run("Nav(top, Start → /, Learn → /learn)\nScreen(Home)\n  Title(\"Hi\")\nScreen(Learn)\n  Title(\"Learn\")");
    expect(phone.querySelector(".g-nav-top .g-nav-brand")!.textContent).toBe("Glide Studio");
    delete document.documentElement.dataset.layout;
  });
  it("Card {side}: its bar names the page you're on, slides the menu in, and picking a page puts it away", async () => {
    const { phone } = run('page is "One"\nScreen(Home)\n  Card {side}\n    Card\n      Card {teal} if page is "One"\n        Text("One")\n      Card → page is "Two"  if page is "One"\n        Text("Two")\n      Card {teal} if page is "Two"\n        Text("Two")\n    Text(page)');
    const bar = phone.querySelector<HTMLElement>(".g-side-open")!, menu = phone.querySelector(".g-side")!.firstElementChild!;
    const on = () => menu.classList.contains("g-side-on");
    expect(bar.textContent).toBe("MenuOne");
    expect([on(), bar.getAttribute("aria-expanded")]).toEqual([false, "false"]);
    bar.click();
    expect([on(), bar.getAttribute("aria-expanded")]).toEqual([true, "true"]);
    phone.querySelector<HTMLElement>(".g-side > .g-text")!.click(); // a tap outside
    expect(on()).toBe(false);
    bar.click();
    menu.querySelector<HTMLElement>(".g-tappable")!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(on()).toBe(false);
    expect(bar.textContent).toBe("MenuTwo");
  });
  it("Card {side}: opening a group in the menu keeps it open; picking a page in it puts it away", async () => {
    const { phone } = run('page is "One"\ngroup is "A"\nScreen(Home)\n  Card {side}\n    Card\n      Card {row} → group is "A"  if group is not "A"\n        Text("A")\n      Card {teal} if group is "A" and page is "One"\n        Text("One")\n      Card {row} → group is "B"  if group is not "B"\n        Text("B")\n      Card → page is "Two"  if group is "B" and page is "One"\n        Text("Two")\n      Card {teal} if group is "B" and page is "Two"\n        Text("Two")\n    Text(page)');
    const bar = phone.querySelector<HTMLElement>(".g-side-open")!, menu = phone.querySelector(".g-side")!.firstElementChild!;
    const tap = async (word: string) => { [...menu.querySelectorAll<HTMLElement>(".g-tappable")].find((c) => c.textContent === word)!.click(); await new Promise((r) => setTimeout(r, 5)); return menu.classList.contains("g-side-on"); };
    bar.click();
    expect([await tap("B"), await tap("A"), await tap("B"), bar.textContent]).toEqual([true, true, true, "MenuOne"]);
    expect([await tap("Two"), bar.textContent]).toEqual([false, "MenuTwo"]);
  });
  it("Card {side}: a menu that starts with a word is a list to pick from, and its bar says that word", async () => {
    const { phone } = run('kind is "All"\nScreen(Home)\n  Card {side}\n    Card\n      Text("Show")\n      Card {teal} if kind is "All"\n        Text("All")\n      Card → kind is "Looks"  if kind is "All"\n        Text("Looks")\n      Card {teal} if kind is "Looks"\n        Text("Looks")\n    Text(kind)');
    const bar = phone.querySelector<HTMLElement>(".g-side-pick > .g-side-open")!, menu = phone.querySelector(".g-side")!.firstElementChild!;
    expect([bar.textContent, bar.getAttribute("aria-label")]).toEqual(["ShowAll", "Show: All"]);
    bar.click();
    menu.querySelector<HTMLElement>(".g-tappable")!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect([bar.textContent, menu.classList.contains("g-side-on")]).toEqual(["ShowLooks", false]);
  });
  it("Title {copy} copies its words, and doesn't open the Card around it", async () => {
    const { phone } = run('Screen(Home)\n  Card → /more\n    Title("Listen") {copy}\nScreen(More)\n  Title("More")');
    let copied = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { copied = t; } } });
    phone.querySelector<HTMLButtonElement>(".g-title > .g-copy-button")!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(copied).toBe("Listen");
    expect(phone.textContent).not.toContain("More");
  });
  it("a Button inside a top Nav sits at the end of the bar and goes where it says", () => {
    const { phone } = run('Nav(top, Start → /, Learn → /learn)\n  Button("Get started") → /learn\nScreen(Home)\n  Title("Hi")\nScreen(Learn)\n  Title("Learn")');
    const nav = phone.querySelector(".g-nav-top")!;
    const b = nav.lastElementChild!.querySelector<HTMLElement>(".g-button")!;
    expect(nav.lastElementChild!.className).toContain("g-nav-end");
    // the links keep together, so a phone can give them a row of their own under the name and the Button
    expect([...nav.querySelectorAll(".g-nav-links > a")].length).toBeGreaterThan(0);
    expect(b.textContent).toBe("Get started");
    b.click();
    expect(phone.querySelector(".g-screen .g-title")!.textContent).toBe("Learn");
  });
  it("Card {code} colors a note, but not the --words of a terminal line", () => {
    const { phone } = run('Card {code}\n  Text("npx glide publish --to=netlify")\n  Text("Title(water) -- how many")');
    expect([...phone.querySelectorAll(".g-code-note")].map((b) => b.textContent)).toEqual(["-- how many"]);
  });
  it("Card {code} colors a line with if when it shows up", async () => {
    const { phone } = run('shade is "Teal"\nScreen(Home)\n  Card {code}\n    Text("Screen(Store)")\n    Text("  Button(\\"Get\\") {teal}") if shade is "Teal"\n    Text("  Button(\\"Get\\") {blue}") if shade is "Blue"\n  Choice(shade, Teal, Blue)');
    [...phone.querySelectorAll<HTMLElement>(".g-pill")][1]!.click();
    await new Promise((r) => setTimeout(r, 0));
    const lines = [...phone.querySelectorAll(".g-code .g-text")];
    expect(lines.length).toBe(2);
    expect(lines[1]!.querySelector(".g-code-style")!.textContent).toBe("{blue}");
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

  it("install[app] adds it once, has finds it by id, remove[app] takes it out, and it's kept on the phone", () => {
    globalThis.localStorage?.removeItem("glide-installed"); // jsdom here has none; the runtime then keeps it in memory
    $.setFetch(async () => ({ id: "pulse", name: "Pulse" }));
    const { phone } = run(`a is Data("a.json")
Button("Install") → install[a] if not installed has a
Badge("Added") if installed has a
Button("Remove") → remove[a] if installed has a
Button("Finish installing") → guide[a] if unfinished has a
Text(installed " installed")`);
    return new Promise<void>((done) => setTimeout(() => {
      const button = (label: string) => [...phone.querySelectorAll<HTMLElement>(".g-button")].find((b) => b.textContent === label);
      const count = () => phone.querySelector(".g-text")!.textContent;
      expect(count()).toBe("0 installed");
      button("Install")!.click();
      expect(count()).toBe("1 installed");
      expect(phone.querySelector(".g-badge")!.textContent).toBe("Added");
      if (globalThis.localStorage) expect(JSON.parse(localStorage.getItem("glide-installed")!)[0].id).toBe("pulse");
      button("Remove")!.click();
      expect(count()).toBe("0 installed");
      expect(button("Install")).toBeTruthy();
      done();
    }, 0));
  });
  it("has: text holds text in any case; an empty search holds everything", () => {
    expect($.has("Sleep Well", "sl")).toBe(true);
    expect($.has("Sleep Well", "games")).toBe(false);
    expect($.has("Sleep Well", "")).toBe(true);
    expect($.has([{ id: "a", name: "A" }], { id: "b", name: "A" })).toBe(false);
  });
  it("guide[app] shows the install steps, and unfinished has the app until the person says it's there", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    $.setFetch(async () => ({ id: "jot-w", name: "Jot", url: "https://jot.example.app" }));
    const { phone } = run(`a is Data("a.json")
Button("Get") → install[a] if not installed has a
Button("Finish installing") → guide[a] if unfinished has a
Button("How to install") → guide[a] if not unfinished has a`);
    return new Promise<void>((done) => setTimeout(() => {
      const press = (label: string) => [...document.querySelectorAll<HTMLElement>("button, .g-button")].find((b) => b.textContent === label)!.click();
      const shown = () => [...phone.querySelectorAll(".g-button")].map((b) => b.textContent);
      press("Get"); press("I'll do it later");
      expect(shown()).toEqual(["Finish installing"]);
      press("Finish installing"); press("It's installed");
      expect(shown()).toEqual(["How to install"]);
      open.mockRestore(); done();
    }, 0));
  });
  it("your own value called unfinished wins over Glide's", () => {
    const { phone } = run(`unfinished is "3 chores"
Text(unfinished)`);
    expect(phone.querySelector(".g-text")!.textContent).toBe("3 chores");
  });
  it("install, open and remove need to know what", () => {
    expect(problems("Button(\"Go\") → open")[0]).toBeDefined();
    expect(problems("Button(\"Go\") → instal[x]\nx is 1")[0]).toContain("Did you mean install");
  });
  it("a small Button is a compact pill", () => {
    const { phone } = run('Button("‹ Back") {ghost, small} → back');
    expect(phone.querySelector(".g-button")!.classList.contains("g-compact")).toBe(true);
  });
  it("Button(\"‹\") is a round arrow that screen readers call Back", () => {
    const { phone } = run('Button("‹") {ghost} → back');
    const b = phone.querySelector(".g-button")!;
    expect(b.classList.contains("g-round")).toBe(true);
    expect(b.getAttribute("aria-label")).toBe("Back");
  });
  it("going somewhere from inside a Sheet closes it", () => {
    const { phone } = run('Screen(Home)\n  Button("Menu") → Sheet\n    Button("Go") → /other\nScreen(Other)\n  Text("other")');
    (phone.querySelector(".g-button") as HTMLElement).click();
    expect(phone.querySelector(".g-sheet")).toBeTruthy();
    (phone.querySelector(".g-sheet .g-button") as HTMLElement).click();
    expect(phone.querySelector(".g-sheet")).toBeNull();
    expect(phone.querySelector(".g-text")!.textContent).toBe("other");
  });
  it("on a wide screen a real app's Nav shows words beside its icons", () => {
    const { phone } = run('Nav\n  Home → /\n  My Apps → /my-apps\nScreen(Home)\n  Text("hi")');
    expect([...phone.querySelectorAll(".g-nav a .g-nav-label")].map((x) => x.textContent)).toEqual(["Home", "My Apps"]);
  });
  it("welcome: shows its screen first, without the Nav, and leaving it once is for good", () => {
    const src = 'welcome: Hello\nNav\n  Home → /\nScreen(Home)\n  Text("home")\nScreen(Hello)\n  Button("Start") → /';
    const { phone } = run(src);
    expect(phone.querySelector(".g-button")!.textContent).toBe("Start");
    expect(phone.classList.contains("g-welcoming")).toBe(true);
    (phone.querySelector(".g-button") as HTMLElement).click();
    expect(phone.querySelector(".g-text")!.textContent).toBe("home");
    expect(phone.classList.contains("g-welcoming")).toBe(false);
    expect(problems('welcome: Hullo\nScreen(Home)\n  Text("a")\nScreen(Hello)\n  Text("b")')).toEqual([expect.stringContaining("welcome: Hullo needs a Screen(Hullo)")]);
  });
  it("Data(\"apps\") reads a Supabase table with the publishable key, sorted, filtered or just one row", async () => {
    const asked: { url: string; key: string }[] = [];
    $.setFetch(async (url, init) => {
      asked.push({ url, key: String((init?.headers as Record<string, string>)?.apikey) });
      return [{ name: "Orbit Run" }, { name: "Pulse Notes" }];
    });
    const head = 'supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\n';
    const { phone } = run(head + 'apps is Data("apps", sort: addedAt, newest)\nstar is Data("apps", where: featured, one)\nScreen(Home)\n  Title(star.name)\n  List(each app in apps)\n    Text(app.name)');
    await new Promise((r) => setTimeout(r, 0));
    // In the order the screen uses them: star is in the Title, above the List.
    expect(asked.map((a) => a.url)).toEqual([
      "https://abc.supabase.co/rest/v1/apps?select=*&featured=is.true&limit=1",
      "https://abc.supabase.co/rest/v1/apps?select=*&order=addedAt.desc.nullslast",
    ]);
    expect(asked[0]!.key).toBe("sb_publishable_x");
    expect(phone.querySelector(".g-title")!.textContent).toBe("Orbit Run");
    expect(phone.querySelectorAll(".g-text").length).toBe(2);
  });
  it("Data(\"words\", by: key) names each row by a column, so a site can read words.hello.text, with its own words as a backup", async () => {
    const asked: string[] = [];
    $.setFetch(async (url) => { asked.push(url); return [{ key: "hello", text: "Hi there", hidden: false }, { key: "learn", text: null, hidden: true }]; });
    const head = 'supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\n';
    const { phone } = run(head + 'site is Data("words", by: key)\nNav(top, Start → /, Learn → /learn if not site.learn.hidden)\nScreen(Home)\n  Title(site.hello.text | "Hello")\n  Text(site.learn.text | "Learn Glide")\n  Card if not site.learn.hidden\n    Text("Shown")\nScreen(Learn)\n  Text("a")');
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).toEqual(["https://abc.supabase.co/rest/v1/words?select=*"]);
    expect(phone.querySelector(".g-title")!.textContent).toBe("Hi there");
    expect(phone.querySelector(".g-text")!.textContent).toBe("Learn Glide");
    expect(phone.querySelector(".g-card")).toBeNull();
    const links = [...phone.querySelectorAll<HTMLAnchorElement>(".g-nav a")];
    expect(links.map((a) => a.hidden)).toEqual([false, true]);
    expect(problems('supabase: "https://a.supabase.co"\nsupabaseKey: "sb_publishable_x"\nsite is Data("words", by: "key")\nScreen(Home)\n  Text("a")')).toEqual([expect.stringContaining("takes a column name, like by: key")]);
  });
  it("Link opens web pages, emails, phone calls and texts, and hides an address that could run code", () => {
    const { phone } = run('a is "javascript:alert(1)"\nb is " JaVaScRiPt:alert(1)"\nc is "data:text/html,hi"\nd is "tel:+2341"\ne is "mailto:a@b.test"\nScreen(Home)\n  Link("a", to: a)\n  Link("b", to: b)\n  Link("c", to: c)\n  Link("d", to: d)\n  Link("e", to: e)');
    const links = [...phone.querySelectorAll<HTMLAnchorElement>(".g-link")];
    expect(links.map((l) => l.hidden)).toEqual([true, true, true, false, false]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([null, null, null, "tel:+2341", "mailto:a@b.test"]);
  });
  it("Link opens a web address in a new tab or a screen here, and hides itself with no address", () => {
    $.setFetch(async () => []);
    const { phone } = run('gh is "https://github.com/glide"\nnone is ""\nScreen(Home)\n  Link("GitHub", to: gh)\n  Link("X", to: none)\n  Link("Learn more", to: "/learn")\nScreen(Learn)\n  Title("Learn")');
    const [git, x, learn] = [...phone.querySelectorAll<HTMLAnchorElement>(".g-link")];
    expect(git!.href).toBe("https://github.com/glide");
    expect(git!.target).toBe("_blank");
    expect(git!.rel).toBe("noopener noreferrer");
    expect(x!.hidden).toBe(true);
    learn!.click();
    expect(phone.querySelector(".g-title")!.textContent).toBe("Learn");
    expect(problems('Screen(Home)\n  Link("GitHub")')).toEqual([expect.stringContaining("Link needs its words (or parts indented under it) and where it goes")]);
    expect(problems('Screen(Home)\n  Link("GitHub", to: "github.com/you")')).toEqual([expect.stringContaining("isn't a web address")]);
  });
  it("a Link or Button named after a network shows its logo; a Link can hold parts as one badge", () => {
    $.setFetch(async () => []);
    const { phone } = run('Screen(Home)\n  Link("Instagram", to: "https://instagram.com/glide")\n  Button("X (Twitter)") → Toast("Soon")\n  Link("Read more", to: "/home")\n  Link(to: "https://example.com")\n    Image("mark.svg", about: "Mark")\n    Text("Made by")');
    const [ig, more, badge] = [...phone.querySelectorAll<HTMLAnchorElement>(".g-link")];
    expect(ig!.classList.contains("g-brand")).toBe(true);
    expect(ig!.getAttribute("aria-label")).toBe("Instagram");
    expect(ig!.querySelector("svg")).not.toBeNull();
    expect(phone.querySelector(".g-button")!.classList.contains("g-brand")).toBe(true);
    expect(more!.classList.contains("g-brand")).toBe(false);
    expect(badge!.classList.contains("g-link-holds")).toBe(true);
    expect(badge!.href).toBe("https://example.com/");
    expect(badge!.querySelector(".g-image")).not.toBeNull();
    expect(badge!.textContent).toContain("Made by");
  });
  it("Data(table) needs supabase: settings, and a secret key is refused", () => {
    expect(problems('apps is Data("apps")\nScreen(Home)\n  Text("a")')).toEqual([expect.stringContaining("Glide needs to know where it lives")]);
    expect(problems('supabase: "https://a.supabase.co"\nsupabaseKey: "sb_secret_abc"\nScreen(Home)\n  Text("a")')).toEqual([expect.stringContaining("Never put it in an app")]);
    expect(problems('x is Data("data/a.json", sort: name)\nScreen(Home)\n  Text("a")')).toEqual([expect.stringContaining("only works on a table")]);
  });
  it("signs in with an emailed code, then Add(…) sends a row as that person; failures are said in plain words", async () => {
    const asked: { url: string; body: unknown; auth?: string }[] = [];
    let codeOk = false;
    $.setFetch(async (url, init) => {
      const h = (init?.headers ?? {}) as Record<string, string>;
      asked.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: h.Authorization });
      if (url.endsWith("/auth/v1/verify")) {
        if (!codeOk) throw new $.Refused(403, { error_code: "otp_expired" });
        return { access_token: "tok", refresh_token: "r", expires_at: Date.now() / 1000 + 3600, user: { id: "u1", email: "sam@example.com" } };
      }
      if (url.includes("/rest/v1/notes") && init?.method === "POST") return null;
      return [];
    });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const head = 'supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nsent is false\n';
    const { phone } = run(head + `Screen(Home)
  Text("Hi " me.email) if signedIn
  Input(email, hint: "Email")
  Input(code, hint: "Code")
  Button("Code") → sendCode[email] then: Toast("Code sent")
  Button("In") → signIn[code] catch: Toast("Nope")
  Button("Send") → Add("notes", text: email, kind: "Tools") then: sent is true
  Button("Out") → signOut
  Text("sent") if sent`);
    const [codeBtn, inBtn, sendBtn, outBtn] = [...phone.querySelectorAll<HTMLElement>(".g-button")];
    const [emailIn, codeIn] = [...phone.querySelectorAll<HTMLInputElement>("input")];
    emailIn!.value = "not an email"; emailIn!.dispatchEvent(new Event("input"));
    codeBtn!.click(); await tick();
    expect(document.querySelector(".g-toast:last-child")!.textContent).toContain("doesn't look like an email");
    emailIn!.value = "Sam@Example.com "; emailIn!.dispatchEvent(new Event("input"));
    codeBtn!.click(); await tick();
    expect(asked.find((a) => a.url.includes("/auth/v1/otp"))).toMatchObject({ body: { email: "sam@example.com", create_user: true } });
    expect([...document.querySelectorAll(".g-toast")].at(-1)!.textContent).toBe("Code sent");
    codeIn!.value = "123456"; codeIn!.dispatchEvent(new Event("input"));
    inBtn!.click(); await tick();
    expect([...document.querySelectorAll(".g-toast")].at(-1)!.textContent).toBe("Nope"); // catch: says what the app wants
    codeOk = true;
    inBtn!.click(); await tick(); await tick();
    expect(asked.find((a) => a.url.endsWith("/verify"))!.body).toEqual({ type: "email", email: "sam@example.com", token: "123456" });
    expect(phone.querySelector(".g-text")!.textContent).toBe("Hi sam@example.com");
    sendBtn!.click(); await tick(); await tick();
    expect(asked.find((a) => a.url === "https://abc.supabase.co/rest/v1/notes")).toMatchObject({ body: { text: "Sam@Example.com ", kind: "Tools" }, auth: "Bearer tok" });
    expect([...phone.querySelectorAll(".g-text")].some((t) => t.textContent === "sent")).toBe(true);
    outBtn!.click(); await tick();
    expect(asked.some((a) => a.url === "https://abc.supabase.co/auth/v1/logout" && a.auth === "Bearer tok")).toBe(true);
    expect([...phone.querySelectorAll(".g-text")].some((t) => t.textContent?.startsWith("Hi"))).toBe(false);
  });
  it("a table read that drops off the network is tried again, so one blip doesn't leave the screen stuck", async () => {
    let tries = 0;
    $.setFetch(async (url) => {
      if (url.includes("/rest/v1/team")) { tries++; if (tries === 1) throw new TypeError("Failed to fetch"); return [{ name: "Ada", admin: true }]; }
      return [];
    });
    const { phone } = run(`supabase: "https://abc.supabase.co"
supabaseKey: "sb_publishable_x"
boss is Data("team", where: admin, one)
Screen(Home)
  Text("Hello " boss.name) if boss
  Text("Not yet") if not boss`);
    await new Promise((r) => setTimeout(r, 50));
    expect(phone.textContent).not.toContain("Hello");
    await new Promise((r) => setTimeout(r, $.retryWaits[0]! + 100));
    expect(tries).toBe(2);
    expect(phone.textContent).toContain("Hello Ada");
  });
  it("an expired sign-in is renewed once, however many tables ask at the same time", async () => {
    const asked: { url: string; auth?: string }[] = [];
    $.setFetch(async (url, init) => {
      asked.push({ url, auth: ((init?.headers ?? {}) as Record<string, string>).Authorization });
      if (url.endsWith("/auth/v1/verify")) return { access_token: "old", refresh_token: "r1", expires_at: Date.now() / 1000 - 10, user: { id: "u3", email: "lee@example.com" } };
      if (url.includes("grant_type=refresh_token")) {
        await new Promise((r) => setTimeout(r, 5));
        return { access_token: "new", refresh_token: "r2", expires_at: Date.now() / 1000 + 3600, user: { id: "u3", email: "lee@example.com" } };
      }
      return [];
    });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const { phone } = run(`supabase: "https://abc.supabase.co"
supabaseKey: "sb_publishable_x"
notes is Data("notes")
tasks is Data("tasks")
pins is Data("pins")
Screen(Home)
  Input(email, hint: "Email")
  Input(code, hint: "Code")
  Button("Code") → sendCode[email]
  Button("In") → signIn[code]
  List(each n in notes)
    Text(n.name)
  List(each t in tasks)
    Text(t.name)
  List(each p in pins)
    Text(p.name)`);
    const [emailIn, codeIn] = [...phone.querySelectorAll<HTMLInputElement>("input")];
    emailIn!.value = "lee@example.com"; emailIn!.dispatchEvent(new Event("input"));
    const [codeBtn, inBtn] = [...phone.querySelectorAll<HTMLElement>(".g-button")];
    codeBtn!.click(); await tick();
    codeIn!.value = "123456"; codeIn!.dispatchEvent(new Event("input"));
    inBtn!.click();
    for (let i = 0; i < 6; i++) { await tick(); await new Promise((r) => setTimeout(r, 5)); }
    expect(asked.filter((a) => a.url.includes("grant_type=refresh_token")).length).toBe(1);
    const reads = asked.filter((a) => a.url.includes("/rest/v1/") && a.auth?.startsWith("Bearer ") && a.auth !== "Bearer sb_publishable_x");
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((a) => a.auth === "Bearer new")).toBe(true);
    // Renewing is the same person: each table is read once for them, not again because the token changed.
    expect(reads.filter((a) => a.url.includes("/rest/v1/notes")).length).toBe(1);
    $.signOut("https://abc.supabase.co", "sb_publishable_x");
  });
  it("the tab's title, the shared address and the Nav's links follow the screen", () => {
    const host = document.createElement("div"); host.id = "app";
    document.body.replaceChildren(host);
    document.head.insertAdjacentHTML("beforeend", '<link rel="canonical" href="https://snacks.test/">');
    history.replaceState(null, "", "/");
    const app = $.start(host, new Function("$", compile('name: "Snacks"\nNav(top, Home → /, Learn → /learn)\nScreen(Home)\n  Link("Go", to: "/learn")\nScreen(Learn, title: "Learn to snack")\n  Title("Hi")').code!)($));
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!;
    expect(document.title).toBe("Snacks");
    expect(host.querySelector(".g-link")!.getAttribute("href")).toBe("/learn");
    const learn = host.querySelector<HTMLElement>('.g-nav a[href="/learn"]')!;
    const held = new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true });
    learn.dispatchEvent(held); // a new tab, please: the browser's job
    expect(held.defaultPrevented).toBe(false);
    expect(app.screen()).toBe("Home");
    learn.click();
    expect(app.screen()).toBe("Learn");
    expect(document.title).toBe("Learn to snack");
    expect(canonical.href).toBe("https://snacks.test/learn");
    app.stop(); canonical.remove(); history.replaceState(null, "", "/");
  });
  it("in a folder of its web host, every address has the folder and the screens never see it", () => {
    const host = document.createElement("div"); host.id = "app"; document.body.replaceChildren(host);
    history.replaceState(null, "", "/water/learn");
    const app = $.start(host, new Function("$", compile('name: "Water"\nNav(top, Home → /, Learn → /learn)\nScreen(Home)\n  Link("Go", to: "/learn")\nScreen(Learn)\n  Title("Hi")').code!)($), "/water");
    expect(app.screen()).toBe("Learn"); // opened, or refreshed, on a screen of its own
    const home = host.querySelector<HTMLElement>('.g-nav a[href="/water/"]')!;
    home.click();
    expect([app.screen(), location.pathname]).toEqual(["Home", "/water/"]);
    host.querySelector<HTMLElement>(".g-link")!.click();
    expect([app.screen(), location.pathname]).toEqual(["Learn", "/water/learn"]);
    app.stop(); history.replaceState(null, "", "/");
  });
  it("opening the email's sign-in link signs in, tidies the address, and a rejected sign-in signs out quietly", async () => {
    $.setFetch(async (url) => (url.endsWith("/auth/v1/user") ? { id: "u2", email: "kim@example.com" } : []));
    const host = document.createElement("div"); host.id = "app";
    document.body.replaceChildren(host);
    vi.stubGlobal("confirm", () => true);
    history.replaceState(null, "", "/#access_token=abc&refresh_token=r&expires_in=3600&type=magiclink");
    const code = compile('supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nScreen(Home)\n  Text("Hi " me.email) if signedIn\n  Text("out") if not signedIn').code!;
    const app = $.start(host, new Function("$", code)($));
    await new Promise((r) => setTimeout(r, 0));
    expect(location.hash).toBe("");
    expect(host.querySelector(".g-text")!.textContent).toBe("Hi kim@example.com");
    $.setFetch(async () => { throw new $.Refused(401); });
    await $.signOut("https://abc.supabase.co", "k");
    expect(host.querySelector(".g-text")!.textContent).toBe("out");
    app.stop();
  });
  it("after Ask(…) the tables are read again, since a function may have changed them", async () => {
    let reads = 0;
    $.setFetch(async (url) => { if (url.includes("/rest/v1/builders")) { reads++; return [{ verified: reads > 1 }]; } return { ok: true }; });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const { phone } = run('supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nprofile is Data("builders", one)\ncheck is ""\nScreen(Home)\n  Text("Verified") if profile.verified\n  Button("Check") → check is Ask("verify-site")');
    await tick(); await tick();
    expect(reads).toBe(1);
    expect(phone.textContent).not.toContain("Verified");
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick(); await tick();
    expect(reads).toBe(2);
    expect(phone.textContent).toContain("Verified");
  });
  it("Ask(\"function\", …) sends values to a Supabase function, keeps its answer, and says its error in plain words", async () => {
    const asked: { url: string; body: unknown }[] = [];
    $.setFetch(async (url, init) => {
      asked.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const b = JSON.parse(String(init?.body ?? "{}")) as { link?: string };
      if (b.link === "https://bad.example") throw new $.Refused(422, { error: "I couldn't find your app's details at that link." });
      return { name: "Focus Garden", about: "Grow a plant" };
    });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const { phone } = run('supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nsite is ""\nappName is ""\nlink is "https://garden.example"\nScreen(Home)\n  Text(appName)\n  Button("Fill") → site is Ask("read-manifest", link: link) then: appName is site.name | appName');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick();
    expect(asked[0]).toEqual({ url: "https://abc.supabase.co/functions/v1/read-manifest", body: { link: "https://garden.example" } });
    expect(phone.querySelector(".g-text")!.textContent).toBe("Focus Garden");
    await expect($.ask("https://abc.supabase.co", "k", "read-manifest", { link: "https://bad.example" })).rejects.toThrow("I couldn't find your app's details at that link.");
    $.setFetch(async () => { throw new $.Refused(400, { code: "P0001", message: "Someone already decided this one." }); });
    await expect($.addRow("https://abc.supabase.co", "k", "decisions", { verdict: "live" })).rejects.toThrow("Someone already decided this one.");
    let saved: RequestInit | undefined;
    $.setFetch(async (url, init) => { if (url.endsWith("/rest/v1/builders") && init?.method === "POST") saved = init; return null; });
    const s = run('supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nbio is "Hi"\nScreen(Home)\n  Button("Save") → Save("builders", bio: bio)');
    s.phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick();
    expect(new Headers(saved?.headers).get("Prefer")).toBe("resolution=merge-duplicates,return=minimal");
    expect(JSON.parse(String(saved?.body))).toEqual({ bio: "Hi" });
    s.app.stop();
    expect(problems('supabase: "https://a.supabase.co"\nsupabaseKey: "sb_publishable_x"\nScreen(Home)\n  Text(Save("x"))')).toEqual([expect.stringContaining("Save(…) saves a row in a table, so it goes after →")]);
    expect(problems('bio is ""\nScreen(Home)\n  Button("a") → Save("builders", bio: bio)')).toEqual([expect.stringContaining('Save("builders") saves in a table')]);
    const head = 'supabase: "https://a.supabase.co"\nsupabaseKey: "sb_publishable_x"\nsite is ""\n';
    expect(problems(head + 'Screen(Home)\n  Text(Ask("x"))')).toEqual([expect.stringContaining("so it goes after →")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → site is Ask(fn)')).toEqual([expect.stringContaining("Ask needs your function's name first")]);
    expect(problems('site is ""\nScreen(Home)\n  Button("a") → site is Ask("x", link: "y")')).toEqual([expect.stringContaining("asks a function on a server")]);
  });
  it("Change(…) and Delete(…) touch the one row with that id, say so when it isn't yours, and a button in a Sheet closes it", async () => {
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const sent: { url: string; method?: string; body?: unknown }[] = [];
    let found = true;
    $.setFetch(async (url, init) => {
      if (init?.method === "PATCH" || init?.method === "DELETE") { sent.push({ url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined }); return found ? [{ id: "a1" }] : []; }
      return [];
    });
    const s = run(`supabase: "https://abc.supabase.co"
supabaseKey: "sb_publishable_x"
pick is "a1"
Screen(Home)
  Button("Hide") → Change("apps", pick, status: "hidden") then: Toast("Hidden")
  Button("More") → Sheet
    Button("Delete") → Delete("apps", pick)`);
    const buttons = () => [...s.phone.querySelectorAll<HTMLElement>(".g-button")];
    buttons()[0]!.click();
    await tick(); await tick();
    expect(sent[0]).toEqual({ url: "https://abc.supabase.co/rest/v1/apps?id=eq.a1", method: "PATCH", body: { status: "hidden" } });
    expect(document.body.textContent).toContain("Hidden");
    buttons()[1]!.click();
    document.querySelector<HTMLElement>(".g-sheet .g-button")!.click();
    await tick(); await tick();
    expect(sent[1]).toMatchObject({ url: "https://abc.supabase.co/rest/v1/apps?id=eq.a1", method: "DELETE" });
    expect(document.querySelector(".g-sheet")).toBeNull();
    found = false;
    await expect($.deleteRow("https://abc.supabase.co", "k", "apps", "a1")).rejects.toThrow("That isn't there any more, or it isn't yours to delete.");
    await expect($.changeRow("https://abc.supabase.co", "k", "apps", "", { a: 1 })).rejects.toThrow("I don't know which row to change.");
    s.app.stop();
    const head = 'supabase: "https://a.supabase.co"\nsupabaseKey: "sb_publishable_x"\nnote is 1\n';
    expect(problems(head + 'Screen(Home)\n  Text(Delete("x", 1))')).toEqual([expect.stringContaining("Delete(…) deletes a row in a table, so it goes after →")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → Change("notes", done: true)')).toEqual([expect.stringContaining("Change needs to know which row")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → Change("notes", note)')).toEqual([expect.stringContaining("Change needs at least one column: value")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → Delete("notes", note, done: true)')).toEqual([expect.stringContaining("Delete removes the whole row")]);
    expect(problems('note is 1\nScreen(Home)\n  Button("a") → Delete("notes", note)')).toEqual([expect.stringContaining('Delete("notes") deletes a row in a table')]);
  });
  it("a screen's row follows its table: after a Change, the screen shows the new copy", async () => {
    const tick = () => new Promise((r) => setTimeout(r, 0));
    let status = "live";
    $.setFetch(async (url, init) => {
      if (init?.method === "PATCH") { status = "pulled"; return [{ id: "a1" }]; }
      return [{ id: "a1", name: "Focus", status }];
    });
    const s = run(`supabase: "https://abc.supabase.co"
supabaseKey: "sb_publishable_x"
apps is Data("apps")
Screen(Home)
  List(each app in apps)
    Button(app.name) → /detail[app]
Screen(Detail[app])
  Text(app.status)
  Button("Pull") → Change("apps", app.id, status: "pulled")`);
    await tick(); await tick();
    s.phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick();
    expect(s.phone.querySelector(".g-text")!.textContent).toBe("live");
    s.phone.querySelector<HTMLElement>(".g-button")!.click();
    for (let i = 0; i < 6; i++) await tick();
    expect(s.phone.querySelector(".g-text")!.textContent).toBe("pulled");
    s.app.stop();
  });
  it("Stars(myStars, pick) are five stars to tap: tapping one sets the value and does what → says", () => {
    const s = run('Screen(Home)\n  Stars(myStars, pick) → Toast("Thanks")\n  Text(myStars)');
    const stars = [...s.phone.querySelectorAll<HTMLElement>(".g-star")];
    expect(stars).toHaveLength(5);
    expect(s.phone.querySelector(".g-text")!.textContent).toBe("0");
    stars[3]!.click();
    expect(s.phone.querySelector(".g-text")!.textContent).toBe("4");
    expect(stars.filter((b) => b.classList.contains("g-on"))).toHaveLength(4);
    expect(stars[3]!.getAttribute("aria-checked")).toBe("true");
    expect(document.body.textContent).toContain("Thanks");
    s.app.stop();
    expect(problems('Screen(Home)\n  Stars(rating)')).toEqual([expect.stringContaining('"rating"')]);
  });
  it("Upload(…) picks pictures, sends each to Supabase Storage as the signed-in person, keeps their web addresses, and can take one off", async () => {
    const sent: { url: string; type?: string; auth?: string }[] = [];
    $.setFetch(async (url, init) => {
      const h = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith("/auth/v1/verify")) return { access_token: "tok", refresh_token: "r", expires_at: Date.now() / 1000 + 3600, user: { id: "u9", email: "ana@example.com" } };
      if (url.includes("/storage/v1/object/")) {
        sent.push({ url, type: h["Content-Type"], auth: h.Authorization });
        if (url.includes("/full/")) throw new $.Refused(400, { statusCode: "413", error: "Payload too large" });
        return { Key: "x" };
      }
      return [];
    });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const { phone } = run(`supabase: "https://abc.supabase.co"
supabaseKey: "sb_publishable_x"
Screen(Home)
  Input(code, hint: "Code")
  Button("In") → signIn[code]
  Upload(shots, many, to: "listings", hint: "Add screenshots")
  Upload(logo, to: "listings")
  Text(shots)`);
    const choose = (box: Element, files: File[]) => {
      const input = box.querySelector<HTMLInputElement>("input[type=file]")!;
      Object.defineProperty(input, "files", { value: files, configurable: true });
      input.dispatchEvent(new Event("change"));
    };
    const [many, one] = [...phone.querySelectorAll(".g-upload")];
    expect(many!.querySelector("input")!.multiple).toBe(true);
    expect(many!.querySelector("input")!.accept).toBe("image/png,image/jpeg,image/webp");
    expect(many!.querySelector(".g-upload-pick")!.textContent).toBe("Add screenshots");
    expect(one!.querySelector(".g-upload-pick")!.textContent).toBe("Add a picture");
    // signed out: nothing is sent
    choose(one!, [new File(["x"], "logo.png", { type: "image/png" })]);
    await tick(); await tick();
    expect(sent).toEqual([]);
    expect(document.querySelector(".g-toast")!.textContent).toBe("Sign in first, then add files.");
    const code = phone.querySelector<HTMLInputElement>(".g-input")!;
    code.value = "123456"; code.dispatchEvent(new Event("input"));
    phone.querySelector<HTMLElement>(".g-button:not(.g-upload-pick)")!.click();
    await tick(); await tick();
    choose(many!, [new File(["a"], "one.png", { type: "image/png" }), new File(["b"], "two.JPG", { type: "image/jpeg" })]);
    for (let i = 0; i < 6; i++) await tick();
    expect(sent.length).toBe(2);
    expect(sent[0]!.url).toMatch(/^https:\/\/abc\.supabase\.co\/storage\/v1\/object\/listings\/u9\/[\w-]+\.png$/);
    expect(sent[1]!.url).toMatch(/\.jpg$/);
    expect(sent[0]!.auth).toBe("Bearer tok");
    expect(sent[1]!.type).toBe("image/jpeg");
    expect(phone.querySelectorAll(".g-text")[0]!.textContent).toBe("2");
    const tiles = many!.querySelectorAll(".g-upload-tile img");
    expect(tiles[0]!.getAttribute("src")).toMatch(/^https:\/\/abc\.supabase\.co\/storage\/v1\/object\/public\/listings\/u9\//);
    many!.querySelector<HTMLElement>(".g-upload-off")!.click();
    expect(phone.querySelectorAll(".g-text")[0]!.textContent).toBe("1");
    expect($.at([1, 2, 3], ["count"])).toBe(3);
    expect($.or([], () => ["x"])).toEqual(["x"]);
    // a video picked where pictures go is turned away before sending
    choose(one!, [new File(["v"], "clip.mp4", { type: "video/mp4" })]);
    await tick();
    expect(sent.length).toBe(2);
    await expect($.sendFile("https://abc.supabase.co", "k", "full", new File(["x"], "a.png", { type: "image/png" }))).rejects.toThrow("too big");
  });
  it("a part whose if reads a table waits until the table has arrived, so it never flashes the wrong thing", async () => {
    let arrive: (v: unknown) => void = () => {};
    $.setFetch(() => new Promise((r) => { arrive = r; }));
    const { phone } = run('supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nteam is Data("reviewers")\nScreen(Home)\n  Text("Not on the team") if not team\n  Text("Welcome") if team');
    await new Promise((r) => setTimeout(r, 0));
    expect(phone.querySelectorAll(".g-text").length).toBe(0);
    arrive([{ email: "a@b.c" }]);
    await new Promise((r) => setTimeout(r, 0));
    expect([...phone.querySelectorAll(".g-text")].map((t) => t.textContent)).toEqual(["Welcome"]);
  });
  it("Upload is checked: it needs a name, a bucket in to:, and supabase:", () => {
    const head = 'supabase: "https://a.supabase.co"\nsupabaseKey: "sb_publishable_x"\n';
    expect(problems(head + 'Screen(Home)\n  Upload(shots, many, to: "listings")\n  Upload(clip, video, to: "listings")\n  List(each s in shots)\n    Image(s, about: "A screenshot") {whole}\n  Video(clip, about: "A look")')).toEqual([]);
    expect(problems(head + 'Screen(Home)\n  Upload(logo)')).toEqual([expect.stringContaining("which Supabase Storage bucket")]);
    expect(problems(head + 'Screen(Home)\n  Upload(logo, to: Pics)')).toEqual(expect.arrayContaining([expect.stringContaining("bucket's name in quotes")]));
    expect(problems(head + 'Screen(Home)\n  Upload("x", to: "pics")')).toEqual([expect.stringContaining("needs a name for the file first")]);
    expect(problems('Screen(Home)\n  Upload(logo, to: "pics")')).toEqual([expect.stringContaining("sends files to Supabase Storage")]);
    expect(problems(head + 'Screen(Home)\n  Text("a") {whole}')).toEqual([expect.stringContaining("whole shows a whole picture")]);
  });
  it("Add and sign-in are checked: they need supabase:, a table name and column: values, and only go after →", () => {
    expect(problems('Screen(Home)\n  Button("a") → sendCode[email]')).toEqual(expect.arrayContaining([expect.stringContaining("signs people in")]));
    const head = 'supabase: "https://a.supabase.co"\nsupabaseKey: "sb_publishable_x"\n';
    expect(problems(head + 'Screen(Home)\n  Button("a") → signIn')).toEqual([expect.stringContaining("signIn needs the code")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → Add("notes")')).toEqual([expect.stringContaining("at least one column")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → Add(note, text: "x")')).toEqual([expect.stringContaining("For a table, put its name in quotes")]);
    expect(problems(head + 'Screen(Home)\n  Add("notes", text: "x")')).toEqual([expect.stringContaining("goes after →")]);
    expect(problems(head + 'Screen(Home)\n  Button("a") → Add("notes", text: "x") then: signOut\n  Text(me.email) if signedIn')).toEqual([]);
  });
  it("the dock folds into one menu icon and unfolds again (a top Nav has no fold button)", () => {
    const { phone } = run('Nav\n  Home → /\nScreen(Home)\n  Text("hi")');
    const nav = phone.querySelector(".g-nav")!, fold = nav.querySelector<HTMLButtonElement>(".g-nav-fold")!;
    expect(fold.getAttribute("aria-label")).toBe("Hide menu");
    fold.click();
    expect(nav.classList.contains("g-nav-min")).toBe(true);
    expect(fold.getAttribute("aria-label")).toBe("Show menu");
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    fold.click();
    expect(nav.classList.contains("g-nav-min")).toBe(false);
    expect(run('Nav(top)\n  Home → /\nScreen(Home)\n  Text("hi")').phone.querySelector(".g-nav-fold")).toBeNull();
  });

  it("Card {clear} drops the glass, Image {round} is a circle, and each warns on the wrong component", () => {
    const { phone } = run('Screen(Home)\n  Card {row, clear}\n    Image("me.svg", about: "Me") {round}\n    Title("Hi")');
    expect(phone.querySelector(".g-card")!.classList.contains("g-clear")).toBe(true);
    expect(phone.querySelector(".g-image")!.classList.contains("g-round")).toBe(true);
    expect(problems('Screen(Home)\n  Text("a") {clear}\n  Text("b") {round}')).toEqual([
      expect.stringContaining("clear takes the glass off a Card"),
      expect.stringContaining("round makes an Image a circle"),
    ]);
  });
  it("on the app's own page the address bar follows the screens, and a link opens the screen it names", async () => {
    $.setFetch(async () => [{ id: "pulse", name: "Pulse" }]);
    const host = document.createElement("div"); host.id = "app";
    document.body.replaceChildren(host);
    const src = APPS + "\nScreen(Today)\n  Text(\"today\")";
    const make = () => new Function("$", compile(src).code!)($);
    expect(make().given).toEqual(["App"]);
    history.replaceState(null, "", "/today");
    let app = $.start(host, make());
    expect(app.screen()).toBe("Today");
    app.go("/");
    expect(location.pathname).toBe("/");
    await new Promise((r) => setTimeout(r, 0));
    (host.querySelector(".g-card") as HTMLElement).click();
    expect(location.pathname).toBe("/app");
    expect((history.state as { value?: { id: string } }).value?.id).toBe("pulse");
    app.stop();
    app = $.start(host, make()); // a refresh: the app's page comes back with its app
    expect(host.querySelector(".g-title")!.textContent).toBe("Pulse");
    app.stop();
    history.replaceState(null, "", "/app"); // a bare link to a screen that needs an app opens the first screen
    app = $.start(host, make());
    expect(app.screen()).toBe("Home");
    app.stop();
  });
  it("Stars paints five stars up to the rating and joins a row's middle column", () => {
    const { phone } = run('Screen(Home)\n  Card {row}\n    Title("Orbit")\n    Stars(4.7)\n  Stars(9)');
    const [a, b] = [...phone.querySelectorAll<HTMLElement>(".g-stars")];
    expect(a!.getAttribute("aria-label")).toBe("4.7 out of 5 stars");
    expect(a!.querySelector<HTMLElement>(".g-stars-fill")!.style.width).toBe("94%");
    expect(a!.querySelector(".g-stars-num")!.textContent).toBe("4.7");
    expect(a!.parentElement!.className).toBe("g-col");
    expect(b!.querySelector<HTMLElement>(".g-stars-fill")!.style.width).toBe("100%");
  });
  it("Steps lights the step you're on, by number or by name, and a Choice can be tiles", () => {
    const { phone } = run('step is 2\nScreen(Home)\n  Steps(step, \"Sign in\", \"Your app\", Check)\n  Steps("Live", Sent, \"Being checked\", Live)\n  Choice(kind, Games, Tools) {tiles}\n  Button("Next") → step is step + 1');
    const [a, b] = [...phone.querySelectorAll<HTMLElement>(".g-steps")];
    const state = (e: HTMLElement) => [...e.children].map((li) => li.classList.contains("g-now") ? "now" : li.classList.contains("g-done") ? "done" : "-").join(" ");
    expect(state(a!)).toBe("done now -");
    expect(a!.querySelector("[aria-current=step]")!.textContent).toBe("Your app");
    expect(state(b!)).toBe("done done now");
    expect(phone.querySelector(".g-choice")!.classList.contains("g-tiles")).toBe(true);
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(state(a!)).toBe("done done now");
    expect(problems('Screen(Home)\n  Steps(1)')).toEqual(["error: Line 2: Steps needs at least two steps after which one you're on, like Steps(2, \"Sign in\", \"Your app\", Check)."]);
    expect(problems('Screen(Home)\n  Text("Hi") {tiles}')[0]).toContain("tiles sets a Choice out as a grid");
  });
  it("Meter fills to how much of the whole there is, stays between empty and full, and can be colored", () => {
    const { phone } = run('left is 12\nScreen(Home)\n  Meter(left, of: 20) {green}\n  Meter(150)\n  Meter(left, of: 0) {gray}\n  Button("Spend") → left is left - 15');
    const [a, b, c] = [...phone.querySelectorAll<HTMLElement>(".g-meter")];
    const width = (e: HTMLElement) => e.querySelector<HTMLElement>(".g-meter-fill")!.style.width;
    expect(a!.getAttribute("role")).toBe("meter");
    expect(width(a!)).toBe("60%");
    expect(a!.getAttribute("aria-valuetext")).toBe("60%");
    expect(a!.getAttribute("aria-valuemax")).toBe("20");
    expect(a!.style.getPropertyValue("--g-meter")).toBe("var(--g-green)");
    expect(width(b!)).toBe("100%"); // out of 100 without of:, and never past full
    expect(width(c!)).toBe("0%");   // nothing to fill out of
    expect(c!.style.getPropertyValue("--g-meter")).toBe("var(--g-gray)"); // gray paints the bar, not its text
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(width(a!)).toBe("0%");   // never below empty
    expect(a!.getAttribute("aria-valuenow")).toBe("0");
    expect(problems('Screen(Home)\n  Meter(of: 5)')).toEqual(["error: Line 2: Meter needs how much there is first, like Meter(balance, of: 50). Without of:, it's out of 100."]);
    expect(problems('Screen(Home)\n  Meter(5, out: 10)')[0]).toContain('Meter doesn\'t have "out:". It understands of:.');
  });
  it("Video plays without sound on a loop, and Flash checks the file, about: and icon:", () => {
    const { phone } = run('Screen(Home)\n  Video("intro.mp4", about: "A quick look at the app")');
    const v = phone.querySelector<HTMLVideoElement>("video.g-video")!;
    expect([v.muted, v.loop, v.controls, v.getAttribute("aria-label")]).toEqual([true, true, true, "A quick look at the app"]);
    expect(v.getAttribute("src")).toBe("intro.mp4");
    expect(problems('Screen(Home)\n  Video("intro.gif", about: "x")')[0]).toContain("Video plays files ending in .mp4, .webm or .mov");
    expect(problems('Screen(Home)\n  Video("intro.mp4")')[0]).toContain("This Video has no description");
    expect(problems('icon: "logo.svg"\nabout: "Grow a plant"\nScreen(Home)')).toEqual(['error: Line 1: icon: needs a square picture ending in .png, like icon: "images/logo.png". 512 by 512 works on every phone.']);
  });
  it("Video on a computer has a button that makes it bigger, then puts it back", () => {
    const proto = HTMLElement.prototype as any, had = proto.showPopover, hadToggle = proto.togglePopover;
    let open = false;
    proto.showPopover = () => {};
    proto.togglePopover = function () { open = !open; this.dispatchEvent(Object.assign(new Event("beforetoggle"), { newState: open ? "open" : "closed" })); };
    try {
      const { phone } = run('Screen(Home)\n  Video("intro.mp4", about: "A quick look")');
      const b = phone.querySelector<HTMLButtonElement>(".g-video-box .g-video-size")!;
      expect(phone.querySelector(".g-video-stage > video.g-video")).not.toBeNull();
      const says = () => b.getAttribute("aria-label");
      expect(says()).toBe("Make bigger");
      b.click(); expect(says()).toBe("Make smaller");
      b.click(); expect(says()).toBe("Make bigger");
    } finally { proto.showPopover = had; proto.togglePopover = hadToggle; }
  });
  it("an Image with no picture, or one that won't load, is an empty tile instead of a broken-picture mark", () => {
    const { phone, app } = run('pic is ""\nScreen(Home)\n  Image(pic, about: "Logo") {icon}\n  Button("Set") → pic is "https://x.example/a.png"');
    const img = phone.querySelector<HTMLImageElement>(".g-image")!;
    expect(img.classList.contains("g-empty")).toBe(true);
    expect(img.hasAttribute("src")).toBe(false);
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(img.classList.contains("g-empty")).toBe(false);
    img.dispatchEvent(new Event("error"));
    expect(img.classList.contains("g-empty")).toBe(true);
    expect(img.alt).toBe("Logo");
    app.stop();
  });
});
