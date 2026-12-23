import { describe, it, expect } from "vitest";
import { check, compile } from "../src/index";

const said = (src: string) => check(src).problems.map((p) => p.message);
const code = (src: string) => JSON.stringify(compile(src));

describe("won if …: a value that works itself out", () => {
  it("is worked out from its condition, and can be used anywhere", () => {
    const src = 'a is 0\nwon if a is 3\nScreen(Home)\n  Title("Well done") if won\n  Button("Go") → a is a + 1 if not won';
    expect(said(src)).toEqual([]);
    expect(code(src)).toContain("const won = () => $.eq(a(), 3);");
  });
  it("carries on below when a line starts with or / and", () =>
    expect(said('a is 0\nb is 0\nwon if a is 3\n  or b is 3\n  and a is not 0\nTitle("Yes") if won')).toEqual([]));
  it("can look at another one", () => expect(said("a is 0\nwon if a is 3\nover if won or a is 9\nTitle(\"End\") if over")).toEqual([]));
  it("can't be changed by hand", () =>
    expect(said('a is 0\nwon if a is 3\nButton("Go") → won is true')).toEqual(["Line 3: won works itself out from line 2, so it can't be changed here. Change one of the values it looks at instead."]));
  it("can't be given to a Toggle", () =>
    expect(said('a is 0\nwon if a is 3\nToggle("Won", won)')).toEqual(["Line 3: Toggle changes its value, but won works itself out from line 2. Give Toggle a value of its own."]));
  it("can't look at itself, straight away or by way of another", () => {
    expect(said('won if won\nTitle("Yes") if won')).toEqual(["Line 1: won looks at itself, so it can never be worked out. Use other values after if."]);
    expect(said('a if b\nb if a\nTitle("Yes") if a')).toHaveLength(2);
  });
  it("can't share a name", () =>
    expect(said('won is 0\nwon if won is 3\nTitle("Yes") if won')[0]).toBe("Line 2: won is set up twice (line 1 and line 2). Keep one, or give one of them another name."));
  it("needs a condition", () => expect(said('won if\nTitle("Yes")')).toEqual(['Line 1: "won if" needs a condition after it, like won if count is 10.']));
  it("spots a misspelled value", () => expect(said('count is 0\nwon if cuont is 3\nTitle("Yes") if won')[0]).toContain("Did you mean count?"));
});

describe("Card {board: 3}: equal squares", () => {
  const board = (look: string, part = "Card") => said(`Screen(Home)\n  ${part} {${look}}\n    Card\n      Text("1")`);
  it("sets how many go across", () => {
    const src = 'Screen(Home)\n  Card {board: 3}\n    Card\n      Text("1")';
    expect(said(src)).toEqual([]);
    expect(code(src)).toContain("g-board");
    expect(code(src)).toContain("--g-board");
  });
  it("needs a whole number from 2 to 20", () => {
    for (const bad of ["board: big", "board: 1", "board: 21", "board: 2.5", "board: 3px"])
      expect(board(bad)).toEqual(["Line 2: board: needs how many squares go across, a whole number from 2 to 20, like Card {board: 3}."]);
  });
  it("only does something on a Card", () => expect(said('Title("Hi") {board: 3}')).toEqual(["Line 1: board sets a Card's parts out as squares, so it does nothing on Title. Put it on a Card."]));
  it("spots a typo", () => expect(board("bord: 3")[0]).toContain("Did you mean board?"));
});
