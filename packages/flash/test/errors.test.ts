import { describe, it, expect } from "vitest";
import { parse } from "../src/index";

const err = (src: string) => {
  const r = parse(src);
  expect(r.program).toBeNull();
  return r.errors[0]!.message;
};

describe("Parse errors are plain English with the line number", () => {
  it("a ( that is never closed", () =>
    expect(err('Card(\n  Title("Hi")\n')).toBe("Line 1: This Card( on line 1 is never closed. Add a ) to finish it."));
  it("an extra ) with nothing to close", () => expect(err('Title("Hi"))')).toBe("Line 1: There's an extra ) here with nothing to close."));
  it("the wrong closing bracket", () =>
    expect(err('Card(\n  Title("Hi")\n}')).toBe("Line 3: I expected ) to close the Card( from line 1, but found }."));
  it("a missing comma between two components", () =>
    expect(err('Card(\n  Title("A")\n  Text("B")\n)')).toBe("Line 3: Put a comma before Text, or a ) to close the Card( from line 1."));
  it("→ with nothing after it", () =>
    expect(err('Button("Go") →')).toBe('Line 1: "→" needs something to do after it, like /apps, back, or Toast("Saved").'));
  it("if with nothing after it", () => expect(err('Badge("New") if')).toBe('Line 1: "if" needs a condition after it, like if signedIn.'));
  it("count is with no value", () => expect(err("count is\nTitle(\"A\")")).toBe('Line 1: "count is" needs a value after it, like count is 0.'));
  it("two components on one line", () =>
    expect(err('Title("A") Text("B")')).toBe("Line 1: I didn't expect Text here. Start it on a new line, or put a comma before it."));
  it("each without in", () => expect(err("List(each app apps)")).toBe('Line 1: I expected "in" after each app, like each app in apps.'));
  it("an unclosed { }", () => expect(err('Title("A"){large')).toContain("Line 1: This { on line 1 is never closed"));
  it("two commas in a row", () => expect(err('Card(Title("A"),, Text("B"))')).toBe("Line 1: There are two commas in a row here. Remove one."));
  it("lexer mistakes come through too", () => expect(err("count = 0")).toBe("Line 1: Glide uses the word is instead of =. Write count is 0."));
  it("never throws, even on nonsense", () => {
    for (const junk of ["(((", ")}]", "→ → →", "if if", "Card({)", ",,,", "x is is", "-", "then:"])
      expect(() => parse(junk)).not.toThrow();
  });
  it("the error has a line and column to point at", () => {
    const e = parse('Title("A")\nCard(\n  Text("B"),\n}').errors[0]!;
    expect(e).toMatchObject({ line: 4, col: 1 });
  });
});
