import { describe, it, expect } from "vitest";
import { compile, ident } from "../src/index";
import counter from "../examples/counter.glide?raw";

describe("Code generator: Glide becomes plain JavaScript", () => {
  it("the Counter becomes this module (snapshot)", () => expect(compile(counter, { format: "module" }).code).toMatchSnapshot());
  it("count is 0 becomes one signal", () => expect(compile("count is 0").code).toContain("const count = $.signal(0);"));
  it("Data(…) loads from the internet", () => expect(compile('apps is Data("https://x.com")').code).toContain('const apps = $.data("https://x.com");'));
  it("dev mode tags each element with its line; production leaves it out", () => {
    expect(compile('Title("Hi")', { dev: true }).code).toContain("line: 1");
    expect(compile('Title("Hi")').code).not.toContain("line:");
  });
  it("text joining becomes text added together", () =>
    expect(compile('count is 0\nTitle("You tapped " count " times")').code).toContain('$.str("You tapped ") + $.str(count()) + $.str(" times")'));
  it("| becomes a fallback", () => expect(compile('name is ""\nTitle(name | "friend")').code).toContain('$.or(name(), () => "friend")'));
  it("if wraps the part so it can come and go", () => expect(compile('on is true\nBadge("New") if on').code).toContain("$.when(() => $.truthy(on()),"));
  it("there is no code while there are mistakes", () => expect(compile('Buton("Go")').code).toBeNull());
  it("warnings don't stop the code", () => expect(compile("Image(placeholder.png)").code).not.toBeNull());
  it("List(each … if …) keeps only the items the condition holds for, and Otherwise shows when none do", () => {
    const code = compile('apps is Data("data/apps.json")\nsearch is ""\nList(each app in apps if app.name has search)\n  Title(app.name)\n  Otherwise\n    Text("No apps match")').code ?? "";
    expect(code).toContain("$.only(apps(), (app) => $.has(");
    expect(code).toMatch(/true, \(\) => \[\s*\$\.Text\(\(\) => "No apps match"/);
  });
  it("size:, percent, sides, space: and move: become looks", () => {
    const look = (line: string) => compile(line).code ?? "";
    expect(look('Text("a") {size: 30}')).toContain('"font-size":"30px"');
    expect(look('Text("a") {size: 150%}')).toContain('"font-size":"24px"');
    expect(look('Image("a.png", about: "a") {size: 50%}')).toContain('"width":"50%"');
    expect(look('Image("a.png", about: "a") {icon, size: 30}')).toContain('"font-size":"30px"');
    expect(look('Button("a") {teal 70%}')).toContain("color-mix(in srgb, var(--g-teal) 70%, transparent)");
    expect(look('Button("a") {teal 100%}')).toBe(look('Button("a") {teal}'));
    expect(look('Text("a") {bold 40%}')).toContain('"font-weight":"520"');
    expect(look('Text("a") {right, space: 8}')).toContain('"margin-left":"auto","margin-right":"8px"');
    expect(look('Text("a") {move: left 20, move: up 5}')).toContain('"translate":"-20px -5px"');
    expect(look('Badge("New") {top right}')).toContain('cls: ["g-corner","g-at-top","g-at-right"]');
    expect(look('Card {center}\n  Text("a")')).toContain("g-holds-center");
  });
  it("{sign} makes a Badge a held-up sign, and warns on anything else", () => {
    const r = compile('Screen(Home)\n  Card {clear}\n    Badge("How it works") {sign}\n    Text("Hi") {sign}\n');
    expect(r.code).toContain('"g-sign"');
    expect(r.problems.map((p) => p.message).join()).toContain("sign makes a Badge");
  });

  it("Drop's looks: {drop}, {outline}, {receipt}, {columns} become classes, and → Sheet {popup} opens in the middle", () => {
    const r = compile('Screen(Home)\n  Card {drop, receipt}\n    Title("1") {outline}\n  Card {columns}\n    Text("a")\n  Button("Me") {drop} → Sheet {popup, drop}\n    Title("You")');
    const code = r.code ?? "";
    expect(r.problems.filter((p) => p.severity === "error")).toEqual([]);
    expect(code).toContain('"g-drop","g-receipt"');
    expect(code).toContain('"g-outline"');
    expect(code).toContain('"g-columns"');
    expect(compile('Screen(Home)\n  Card {side}\n    Card\n      Text("menu")\n    Text("page")').code).toContain('"g-side"');
    expect(code).toContain('["g-popup","g-drop"]');
  });
  it("{story} and {orb} are Card looks", () => {
    const r = compile('Screen(Home)\n  Card {purple, story}\n    Title("Hi")\n  Card {orb}\n    Text("a")');
    expect(r.code ?? "").toContain('"g-story"');
    expect(r.code ?? "").toContain('"g-orb"');
    expect(compile('Text("a") {story}').problems.map((p) => p.message).join()).toContain("story is a look for a Card");
  });
  it("{wide} shows a part only on a wide window", () => {
    const r = compile('Screen(Home)\n  Card {clear, wide}\n    Text("a")\n  Text("b") {wide}');
    expect(r.problems.filter((p) => p.level === "error")).toEqual([]);
    expect(r.code ?? "").toContain('"g-wide"');
  });
  it("light: gives an Image another picture for the light look", () => {
    const r = compile('Screen(Home)\n  Image("home.jpg", light: "home-light.jpg", about: "Home")');
    expect(r.problems).toEqual([]);
    expect(r.code ?? "").toContain("home-light.jpg");
  });
  it("{backdrop} is an Image look, for a picture that fills a story Card", () => {
    expect(compile('Screen(Home)\n  Card {story}\n    Image("shots/a.svg") {backdrop}\n    Title("Hi")').code ?? "").toContain('"g-backdrop"');
    expect(compile('Text("a") {backdrop}').problems.map((p) => p.message).join()).toContain("backdrop fills a story Card");
  });
  it("{live} is a Text look: a glowing dot before the words", () => {
    expect(compile('Screen(Home)\n  Text("Wed 9 Dec") {live}').code ?? "").toContain('"g-live"');
    expect(compile('Screen(Home)\n  Title("a") {live}').problems.map((p) => p.message).join()).toContain("live puts a glowing dot");
  });
  it("{initials} is a Badge look", () => {
    expect(compile('Screen(Home)\n  Badge("Tola Ade") {initials}').code ?? "").toContain('"g-initials"');
    expect(compile('Text("a") {initials}').problems.map((p) => p.message).join()).toContain("initials shows a name's first letters");
  });
  it("Data(…, first: 3) asks the table for just three rows", () => {
    expect(compile('supabase: "https://x.supabase.co"\nsupabaseKey: "k"\nlatest is Data("comments", sort: at, newest, first: 3)').code ?? "").toContain('"first":"3"');
    expect(compile('latest is Data("comments", first: "a")').problems.map((p) => p.message).join()).toContain("first: takes a whole number");
  });
  it("{outline} away from a Title is a warning", () =>
    expect(compile('Text("1") {outline}').problems.map((p) => p.message).join()).toContain("outline draws a Title's letters"));
  it("Glide names that JavaScript reserves still work", () => expect(ident("new")).toBe("new_"));
});
