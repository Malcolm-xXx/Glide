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
  it("a component with a small letter", () => {
    expect(err("screen(home)")).toBe("Line 1: The S should be a capital letter: Screen, not screen.");
    expect(err('Button("Go") → toast("Hi")')).toBe("Line 1: The T should be a capital letter: Toast, not toast.");
    expect(err('Screen(Home)\n  card\n    Text("Hi")')).toBe("Line 2: The C should be a capital letter: Card, not card.");
    expect(err('titel("Hi")')).toContain('The T in "titel" should be a capital letter');
  });
  it("if with nothing after it", () => expect(err('Badge("New") if')).toBe('Line 1: "if" needs a condition after it, like if signedIn.'));
  it("count is with no value", () => expect(err("count is\nTitle(\"A\")")).toBe('Line 1: "count is" needs a value after it, like count is 0.'));
  it("two components on one line", () =>
    expect(err('Title("A") Text("B")')).toBe("Line 1: I didn't expect Text here. Start it on a new line, or put a comma before it."));
  it("an if on its own line, with lines under it", () => {
    const say = 'An if goes at the end of the line it\'s for, like Text("Hi") if signedIn. To show several things together, put them inside a Card {clear} and write the if after it.';
    expect(err('a is 1\nScreen(Home)\n  Text("A")\n  if a is 1\n    Text("B")')).toBe(`Line 4: ${say}`);
    expect(err('a is 1\nScreen(Home)\n  Card\n    Text("A")\n  if a is 1\n    Text("B")')).toBe(`Line 5: ${say}`);
    expect(parse('a is 1\nCard\n  if a is 1\n  Text("B")').errors).toEqual([]);
    expect(parse('a is 1\nButton("Go")\n  → back\n  if a is 1').errors).toEqual([]);
  });
  it("each without in", () => expect(err("List(each app apps)")).toBe('Line 1: I expected "in" after each app, like each app in apps.'));
  it("an unclosed { }", () => expect(err('Title("A"){large')).toContain("Line 1: This { on line 1 is never closed"));
  it("two commas in a row", () => expect(err('Card(Title("A"),, Text("B"))')).toBe("Line 1: There are two commas in a row here. Remove one."));
  it("lexer mistakes come through too", () => expect(err("count = 0")).toBe("Line 1: Glide uses the word is instead of =. Write count is 0."));
  it("a line indented under something that isn't a component", () =>
    expect(err('count is 0\n  Title("A")')).toBe('Line 2: Line 2 is indented, but "count" isn\'t a component, so nothing can go inside it. Move line 2 back to line up with line 1.'));
  it("a line whose spacing lines up with nothing above it", () =>
    expect(err('Screen(Home)\n  Card\n    Title("A")\n   Text("B")')).toBe(
      "Line 4: This line's spacing doesn't line up with the lines above. Use 4 spaces to put it inside Card (line 2), or 2 spaces to put it next to Card."));
  it("mixing tabs and spaces", () =>
    expect(err('Card\n  Title("A")\n\tText("B")')).toBe("Line 3: This line is indented with tabs, but earlier lines use spaces. Use spaces here too."));
  it("never throws, even on nonsense", () => {
    for (const junk of ["(((", ")}]", "→ → →", "if if", "Card({)", ",,,", "x is is", "-", "then:", "  a\n b\n   c", "Card\n  \n\t x"])
      expect(() => parse(junk)).not.toThrow();
  });
  it("the error has a line and column to point at", () => {
    const e = parse('Title("A")\nCard(\n  Text("B"),\n}').errors[0]!;
    expect(e).toMatchObject({ line: 4, col: 1 });
  });
});
