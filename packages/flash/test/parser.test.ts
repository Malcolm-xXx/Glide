import { describe, it, expect } from "vitest";
import { parse, type Program, type Call, type Node } from "../src/index";

function ok(src: string): Program {
  const r = parse(src);
  if (!r.program) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r.program;
}
const first = (src: string) => ok(src).body[0]!;
const call = (src: string) => first(src) as Call;

describe("Parser: the file", () => {
  it('name: "Pulse Notes" is an app setting', () =>
    expect(first('name: "Pulse Notes"')).toMatchObject({ kind: "Setting", name: "name", value: { kind: "Text", value: "Pulse Notes" } }));
  it("count is 0 declares a value that can change", () =>
    expect(first("count is 0")).toMatchObject({ kind: "State", name: "count", value: { kind: "Number", value: 0 } }));
  it('apps is Data("…") declares data from the internet', () =>
    expect(first('apps is Data("https://api.example.com/apps")')).toMatchObject({
      kind: "State", name: "apps", value: { kind: "Call", name: "Data", args: [{ kind: "Text", value: "https://api.example.com/apps" }] },
    }));
  it("each new line starts a new part", () => expect(ok('Title("A")\nText("B")').body).toHaveLength(2));
  it("an empty file is fine", () => expect(ok("-- nothing yet\n").body).toEqual([]));
});

describe("Parser: components", () => {
  it("( ) contains: Card( Title(\"Hi\") )", () =>
    expect(call('Card( Title("Hi") )')).toMatchObject({ name: "Card", args: [{ kind: "Call", name: "Title" }] }));
  it("an empty component: Divider()", () => expect(call("Divider()")).toMatchObject({ name: "Divider", args: [] }));
  it(", separates what's inside", () => expect(call('Card(Title("A"), Text("B"))').args).toHaveLength(2));
  it("trailing commas are fine", () => expect(call('Card(Title("A"), Text("B"),)').args).toHaveLength(2));
  it("line breaks inside ( ) don't matter", () => expect(call('Card(\n  Title("A"),\n  Text("B")\n)').args).toHaveLength(2));
  it("{ } looks like: Title(\"Hi\"){large, bold}", () =>
    expect(call('Title("Hi"){large, bold}').styles).toMatchObject([{ kind: "Ref", path: ["large"] }, { kind: "Ref", path: ["bold"] }]));
  it("# color inside { }", () => expect(call('Badge("New"){#00C9A7}').styles).toMatchObject([{ kind: "Color", value: "#00C9A7" }]));
  it("a number size inside { }", () => expect(call('Title("A"){20}').styles).toMatchObject([{ kind: "Number", value: 20 }]));
  it(": named style inside { }: animate: fade", () =>
    expect(call('Card(){animate: fade}').styles).toMatchObject([{ kind: "NamedArg", name: "animate", value: { path: ["fade"] } }]));
  it(": named argument: hint: \"Your name\"", () =>
    expect(call('Input(name, hint: "Your name")').args[1]).toMatchObject({ kind: "NamedArg", name: "hint", value: { kind: "Text" } }));
  it("Screen(Home, fallback: Error)", () =>
    expect(call("Screen(Home, fallback: Error)").args).toMatchObject([{ kind: "Ref", path: ["Home"] }, { kind: "NamedArg", name: "fallback" }]));
  it("List(each app in apps, …) repeats for every item", () =>
    expect(call("List(each app in apps, Card(Title(app.name)))")).toMatchObject({
      name: "List", each: { kind: "Each", item: "app", source: { path: ["apps"] } }, args: [{ name: "Card" }],
    }));
});

describe("Parser: values", () => {
  it("text joins by sitting side by side (no + needed)", () =>
    expect(call('Text("You tapped " count " times")').args[0]).toMatchObject({
      kind: "Join", parts: [{ kind: "Text" }, { kind: "Ref", path: ["count"] }, { kind: "Text" }],
    }));
  it("| or, if missing: name | \"friend\"", () =>
    expect(call('Title(name | "friend")').args[0]).toMatchObject({ kind: "Fallback", value: { path: ["name"] }, fallback: { value: "friend" } }));
  it('| sits closer than joining: "Hello, " name | "friend"', () =>
    expect(call('Title("Hello, " name | "friend")').args[0]).toMatchObject({ kind: "Join", parts: [{ kind: "Text" }, { kind: "Fallback" }] }));
  it("dotted names: app.cover | placeholder.png", () =>
    expect(call("Image(app.cover | placeholder.png)").args[0]).toMatchObject({ value: { path: ["app", "cover"] }, fallback: { path: ["placeholder", "png"] } }));
  it("math: count + 1 * 2 multiplies first", () =>
    expect(call("Text(count + 1 * 2)").args[0]).toMatchObject({ kind: "Math", op: "+", right: { kind: "Math", op: "*" } }));
});

describe("Parser: → actions", () => {
  const action = (src: string) => call(src).action;
  it("→ /apps goes to a screen", () => expect(action('Button("Go") → /apps')).toMatchObject({ kind: "Route", path: "/apps" }));
  it("→ / goes home", () => expect(action('Button("Go") → /')).toMatchObject({ kind: "Route", path: "/" }));
  it("[ ] with this value: → /detail[app]", () =>
    expect(action('Button("Go") → /detail[app]')).toMatchObject({ kind: "Route", path: "/detail", with: { path: ["app"] } }));
  it("-> works the same as →", () => expect(action('Button("Go") -> /apps')).toMatchObject({ kind: "Route", path: "/apps" }));
  it("→ back", () => expect(action('Button("Back") → back')).toMatchObject({ kind: "Back" }));
  it("→ count is count + 1 changes a value", () =>
    expect(action('Button("Add one") → count is count + 1')).toMatchObject({ kind: "Set", target: ["count"], value: { kind: "Math", op: "+" } }));
  it('→ Toast("Saved!") shows a pop-up', () => expect(action('Button("Save") → Toast("Saved!")')).toMatchObject({ kind: "Call", name: "Toast" }));
  it("→ Sheet( … ) opens a drawer", () => expect(action('Button("More") → Sheet(Title("Hi"))')).toMatchObject({ kind: "Call", name: "Sheet" }));
  it("→ install[app] runs a named action", () => expect(action('Button("Get") → install[app]')).toMatchObject({ kind: "Do", name: "install", with: { path: ["app"] } }));
  it("then: and catch: chain steps", () =>
    expect(action('Button("Save") → save[note] then: Toast("Saved") catch: Toast("Could not save. Try again.")')).toMatchObject({
      kind: "Chain", steps: [{ kind: "Do", name: "save" }, { kind: "Call", name: "Toast" }], catch: { kind: "Call", name: "Toast" },
    }));
  it("a plain name can do something too: Home → /", () =>
    expect(call("Nav(bottom, Home → /)").args[1]).toMatchObject({ kind: "Item", value: { path: ["Home"] }, action: { kind: "Route", path: "/" } }));
});

describe("Parser: if conditions", () => {
  const cond = (src: string) => call(src).condition;
  it("if only when: Badge(\"New\") if app.isNew", () => expect(cond('Badge("New") if app.isNew')).toMatchObject({ kind: "Truthy", value: { path: ["app", "isNew"] } }));
  it("not: if not app.installed", () => expect(cond('Badge("Get") if not app.installed')).toMatchObject({ kind: "Not", value: { kind: "Truthy" } }));
  it("and: if signedIn and app.free", () => expect(cond('Badge("A") if signedIn and app.free')).toMatchObject({ kind: "And" }));
  it("or: if app.free or app.owned", () => expect(cond('Badge("A") if app.free or app.owned')).toMatchObject({ kind: "Or" }));
  it("and binds tighter than or", () => expect(cond('Badge("A") if a or b and c')).toMatchObject({ kind: "Or", right: { kind: "And" } }));
  it("inside if, is means equals: if count is 0", () =>
    expect(cond('Badge("Zero") if count is 0')).toMatchObject({ kind: "Is", negated: false, right: { kind: "Number", value: 0 } }));
  it('is not: if name is not ""', () => expect(cond('Badge("Hi") if name is not ""')).toMatchObject({ kind: "Is", negated: true }));
  it("→ action then if condition, in that order", () => {
    const c = call('Button("Install") → install[app] if not app.installed');
    expect(c.action).toMatchObject({ kind: "Do" });
    expect(c.condition).toMatchObject({ kind: "Not" });
  });
});

describe("Parser: positions", () => {
  it("every node has a line and a column", () => {
    const p = ok('count is 0\nScreen(Home)\n  Card(\n    Title("Hi"){large} → /apps if count is 0,\n  )');
    const seen: Node[] = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") {
        if ("kind" in v) seen.push(v as Node);
        Object.values(v).forEach(walk);
      }
    };
    walk(p);
    expect(seen.length).toBeGreaterThan(10);
    for (const n of seen) {
      expect(n.line, n.kind).toBeGreaterThan(0);
      expect(n.col, n.kind).toBeGreaterThan(0);
    }
  });
  it("Title on line 4 says line 4, column 5", () => {
    const card = (ok('count is 0\nScreen(Home)\n  Card(\n    Title("Hi"),\n  )').body[1] as Call).args[1] as Call;
    expect(card.args[0]).toMatchObject({ line: 4, col: 5 });
  });
});

describe("Parser: the tree (indented lines go inside)", () => {
  const screen = (src: string) => call(src);
  it("a line indented under a component goes inside it", () =>
    expect(screen('Screen(Home)\n  Title("Hi")').args).toMatchObject([{ path: ["Home"] }, { kind: "Call", name: "Title" }]));
  it("lines at the same indent are siblings", () =>
    expect(screen('Card\n  Title("A")\n  Text("B")\n  Button("C")').args.map((a) => (a as Call).name)).toEqual(["Title", "Text", "Button"]));
  it("deeper indentation nests deeper", () => {
    const s = screen('Screen(Home)\n  Card\n    Title("Hi")');
    expect(s.args[1]).toMatchObject({ name: "Card", args: [{ name: "Title" }] });
  });
  it("lining back up leaves the inner component", () => {
    const s = screen('Screen(Home)\n  Card\n    Title("In")\n  Text("Out")');
    expect((s.args[1] as Call).args).toHaveLength(1);
    expect(s.args[2]).toMatchObject({ name: "Text" });
  });
  it("a component can be written alone: Card, Divider", () =>
    expect(screen("Card\n  Divider")).toMatchObject({ name: "Card", args: [{ kind: "Call", name: "Divider", args: [] }] }));
  it("a lone component can still have a look: Card {animate: fade}", () =>
    expect(screen("Card {animate: fade}")).toMatchObject({ name: "Card", styles: [{ kind: "NamedArg", name: "animate" }] }));
  it("→ and if on the lines below belong to the line above", () => {
    const b = screen('Button("Install") {teal}\n  → install[app]\n  if not app.installed');
    expect(b.action).toMatchObject({ kind: "Do", name: "install" });
    expect(b.condition).toMatchObject({ kind: "Not" });
    expect(b.args).toHaveLength(1);
  });
  it("→ Sheet takes the indented lines below it", () => {
    const b = screen('Button("More") → Sheet\n  Title("Hi")');
    expect(b.args).toHaveLength(1);
    expect(b.action).toMatchObject({ kind: "Call", name: "Sheet", args: [{ name: "Title" }] });
  });
  it("blank lines and comments don't break the tree", () =>
    expect(screen('Card\n  Title("A")\n\n  -- a note\n  Text("B")').args).toHaveLength(2));
  it("tabs work too", () => expect(screen('Card\n\tTitle("A")\n\tText("B")').args).toHaveLength(2));
  it("List(each app in apps) with the card indented below", () =>
    expect(screen("List(each app in apps)\n  Card\n    Title(app.name)")).toMatchObject({
      each: { item: "app" }, args: [{ name: "Card", args: [{ name: "Title" }] }],
    }));
  it("names with → become items inside a List", () =>
    expect(screen("List\n  Account → /account\n  Saved apps → /saved").args).toMatchObject([
      { kind: "Item", action: { path: "/account" } }, { kind: "Item", value: { kind: "Join" } },
    ]));
  it("inside ( ) the spacing doesn't matter", () =>
    expect(screen('Card(\n      Title("A"),\n  Text("B"),\n)').args).toHaveLength(2));
  it("the tree style and the bracket style read the same", () => {
    const tree = parse('Card {gray}\n  Title("A")\n  Button("B") → /b').program!;
    const brackets = parse('Card(Title("A"), Button("B") → /b){gray}').program!;
    // inner only says where the indented lines start, which the bracket style doesn't have
    const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (["line", "col", "start", "end", "inner"].includes(k) ? undefined : x)));
    expect(strip(tree)).toEqual(strip(brackets));
  });
});
