import { describe, it, expect } from "vitest";
import { check, compile } from "../src/index";
const said = (src: string) => check(src).problems.map((p) => p.message);
const code = (src: string) => JSON.stringify(compile(src)).replace(/\\"/g, '"');

describe("remember: a value kept on the phone", () => {
  it("keeps it, and can start again each day", () => {
    const src = 'remember best is 0\nremember glasses is 0 each day\nTitle(best " and " glasses)';
    expect(said(src)).toEqual([]);
    expect(code(src)).toContain('$.remember("best", () => 0)');
    expect(code(src)).toContain('$.remember("glasses", () => 0, true)');
  });
  it("needs a value set up after it", () => {
    expect(said("remember best")[0]).toBe("Line 1: remember keeps a value on the phone, so set the value up after it, like remember count is 0.");
    expect(said("remember best is")[0]).toContain('"best is" needs a value after it');
  });
  it("a value can still be called remember", () => expect(said("remember is 0\nTitle(remember)")).toEqual([]));
  it("doesn't keep what comes from the internet", () => expect(said('remember a is Data("x.json")\nTitle(a)')[0]).toContain("Leave remember out."));
});

describe("lists in a value", () => {
  const top = "remember notes is empty\nnote is \"\"\n";
  it("Add, Change and Delete work with no quotes and no Supabase", () => {
    const src = top + 'Button("a") → Add(notes, text: note) then: note is ""\nButton("b") → Add(notes, first, text: note)\nList(each n in notes)\n  Button("c") → Change(notes, n.id, done: true)\n  Button("d") → Delete(notes, n.id)\nButton("e") → Delete(notes, done: true) if notes is not empty';
    expect(said(src)).toEqual([]);
    const made = compile(src).code!;
    expect(made).toContain('$.addTo(notes, { "text": note() })');
    expect(made).toContain('$.addTo(notes, { "text": note() }, true)');
    expect(made).toContain('$.changeIn(notes, $.at(n(), ["id"]), { "done": true })');
    expect(made).toContain('$.deleteFrom(notes, undefined, { "done": true })');
    expect(made).not.toContain("attempt");
  });
  it("explains each slip", () => {
    expect(said("count is 0\nButton(\"a\") → Add(count, text: 1)")).toEqual(["Line 2: count isn't a list. Start it as one, like remember count is empty."]);
    expect(said(top + 'Button("a") → Add(notes, note)')[0]).toContain("Give each thing in the row a name");
    expect(said(top + 'Button("a") → Change(notes, done: true)')[0]).toContain("Change needs which row and what to change");
    expect(said(top + 'Button("a") → Delete(notes)')[0]).toContain("Delete needs which row");
    expect(said(top + 'Button("a") → Add(nots, text: note)')[0]).toContain("Did you mean notes?");
    expect(said('n is Data("n.json")\nButton("a") → Add(n, text: "x")')[0]).toContain("comes from Data");
  });
  it("tables in quotes still work as before", () => expect(said('Button("a") → Add("notes", text: "x")')[0]).toContain("supabase:"));
});

describe("Random, Every, more than, money and clock", () => {
  it("Random picks into a value", () => {
    expect(said('dice is Random(1, 6)\nButton("Roll") → dice is Random(1, 6)\nTitle(dice)')).toEqual([]);
    expect(code('side is ""\nButton("Flip") → side is Random("Heads", "Tails")')).toContain('side.set($.random("Heads", "Tails"))');
  });
  it("Random says where it goes, and what it needs", () => {
    expect(said("Title(Random(1, 6))")[0]).toContain("keep what it picked in a value first");
    expect(said("dice is Random()")[0]).toContain("Random needs what to pick from");
    expect(said("dice is Random(6)")[0]).toContain("more than one thing");
  });
  it("Every does something again and again", () => {
    const src = 'left is 60\nScreen(Home)\n  Every("1 second") → left is left - 1 if left is more than 0\n  Title(left) {clock}';
    expect(said(src)).toEqual([]);
    expect(code(src)).toContain('$.Every(() => "1 second", () => { left.set($.math("-", left(), 1)) })');
    expect(code(src)).toContain("$.more(left(), 0)");
    expect(code(src)).toContain("$.clock(left())");
  });
  it("Every explains each slip", () => {
    expect(said('Every("1 second")')[0]).toContain("Every needs something to do each time");
    expect(said('a is 0\nEvery("soon") → a is 1')[0]).toContain("isn't a wait Glide knows");
    expect(said('a is 0\nEvery("0.01 seconds") → a is 1')[0]).toContain("too fast");
  });
  it("money writes the number, not the words beside it", () => expect(code('share is 5\nTitle("Each: " share) {money}')).toContain('$.str("Each: ") + $.str($.money(share()))'));
  it("not less than", () => expect(code('a is 1\nText("x") if a is not less than 3')).toContain("!$.less(a(), 3)"));
  it("your own today wins over Glide's", () => {
    expect(code("Text(today)")).toContain("$.today()");
    expect(code('today is Data("t.json")\nText(today.date)')).not.toContain("$.today()");
    expect(code('days is Data("t.json")\nList(each today in days)\n  Text(today.date)')).not.toContain("$.today()");
  });
});

describe("ring, number and color", () => {
  it("a round Meter holds parts in its middle; a flat one says so", () => {
    expect(said('left is 5\nMeter(left, of: 60) {ring}\n  Title(left)')).toEqual([]);
    expect(code('left is 5\nMeter(left, of: 60) {ring}\n  Title(left)')).toMatch(/\$\.Meter\(.*g-ring.*\$\.Title/s);
    expect(said('left is 5\nMeter(left, of: 60)\n  Title(left)')[0]).toContain("Add {ring}");
  });
  it("number is for an Input, ring for a Meter", () => {
    expect(said('Input(bill) {number}')).toEqual([]);
    expect(said('Text("a") {number}')[0]).toContain("does nothing on Text");
    expect(said('Card {ring}')[0]).toContain("does nothing on Card");
  });
  it("color: takes a name or a hex", () => {
    expect(said("color: blue")).toEqual([]);
    expect(said("color: #7C5CFF")).toEqual([]);
    expect(said("color: bleu")[0]).toContain("like color: blue");
  });
});

it("a sum in ( ) can sit beside words", () => {
  expect(said('bill is 9\nText("Each: " (bill / 2) " today")')).toEqual([]);
  expect(code('bill is 9\nText("Each: " (bill / 2))')).toContain('$.str("Each: ") + $.str($.math("/", bill(), 2))');
});

describe("games: placed parts, swipes and whole lists at once", () => {
  const rocks = "remember rocks is empty\n";
  it("a part stands on a square of a board", () => {
    const src = 'lane is 2\nCard {board: 5, down: 8}\n  Image("ship.svg", about: "Your ship", x: lane, y: 7, size: 2)';
    expect(said(src)).toEqual([]);
    expect(code(src)).toMatch(/\$\.place\(\$\.Image\(.*lane\(\).*7.*2/s);
    expect(code(src)).toMatch(/--g-down\W+8/);
  });
  it("down: needs board:, and a fair number", () => {
    expect(said('Card {down: 8}\n  Text("a")')[0]).toContain("goes with board:");
    expect(said('Card {board: 5, down: 90}\n  Text("a")')[0]).toContain("from 2 to 40");
  });
  it("x and y stand only on parts that can be placed", () => expect(said('Button("Go", x: 3) → back')[0]).toContain("x:"));
  it("Swipe reads a way and does something", () => {
    expect(said("lane is 2\nSwipe(left) → lane is lane - 1")).toEqual([]);
    expect(code("lane is 2\nSwipe(left) → lane is lane - 1")).toContain('$.Swipe("left", () => { lane.set($.math("-", lane(), 1)) })');
    expect(said("lane is 2\nSwipe(sideways) → lane is 1")[0]).toContain("left, right, up or down");
    expect(said("Swipe(left)")[0]).toContain("something to do");
  });
  it("Change and Delete work on each one that fits", () => {
    const src = rocks + 'Button("Step") → Change(each rock in rocks if rock.y is less than 9, y: rock.y + 1) then: Delete(each rock in rocks if rock.y is 9)';
    expect(said(src)).toEqual([]);
    expect(code(src)).toContain('$.changeEach(rocks, (rock) => $.less(');
    expect(code(src)).toContain('$.deleteEach(rocks, (rock) => $.eq(');
  });
  it("Change each says what's missing", () => {
    expect(said(rocks + 'Button("x") → Change(each rock in rocks)')[0]).toContain("needs what to change");
    expect(said('Button("x") → Delete(each rock in stones if rock.old)').join(" ")).toContain("works on a list you set up");
  });
  it("any asks if at least one fits", () => {
    const src = rocks + 'Text("Crash") if any rock in rocks where rock.y is 9 and rock.x is 2';
    expect(said(src)).toEqual([]);
    expect(code(src)).toMatch(/\$\.any\(rocks\(\), \(rock\) => \(\$\.eq\(.*&&/);
    expect(code(rocks + 'Text("Clear") if not any rock in rocks where rock.y is 9')).toContain("!($.any(");
    expect(said(rocks + 'Text("a") if any rock in rocks')[0]).toContain('needs "where"');
  });
  it("a value may still be called any", () => expect(said("any is 1\nText(any)")).toEqual([]));
  it("Random picks from the ones that fit", () => expect(code(rocks + 'pick is ""\nButton("x") → pick is Random(each rock in rocks if rock.y is 1)')).toContain("$.random($.only(rocks()"));
});

describe("Find", () => {
  const top = 'remember notes is empty\nopen is ""\nchosen is ""\n';
  it("gives the first one that fits", () => {
    const src = top + 'Button("Open") → chosen is Find(each n in notes if n.id is open)';
    expect(said(src)).toEqual([]);
    expect(code(src)).toContain("chosen.set($.find($.only(notes(), (n) => $.eq(");
  });
  it("says what it needs", () => {
    expect(said(top + 'Button("Open") → chosen is Find(notes)')[0]).toContain("what to look for");
    expect(said(top + "Find(each n in notes if n.done)")[0]).toContain("goes in a value");
  });
  it("Random can fill a row", () => expect(said(top + 'Button("a") → Add(notes, x: Random(1, 5))')).toEqual([]));
});
