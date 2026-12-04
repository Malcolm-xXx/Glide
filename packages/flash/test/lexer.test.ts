import { describe, it, expect } from "vitest";
import { lex } from "../src/index";

const kinds2 = (src: string) => lex(src, { comments: true }).tokens.map((t) => `${t.type}:${t.value}`);
const kinds = (src: string) => lex(src).tokens.map((t) => `${t.type}:${t.value}`);

describe("Lexer: reading words and symbols", () => {
  it("a capitalized name is a component", () => expect(kinds("Title")).toEqual(["component:Title"]));
  it("a lowercase name is a word, and app.name stays one name", () =>
    expect(kinds("count app.name")).toEqual(["word:count", "word:app.name"]));
  it("slide-up is one word (a dash between letters joins them)", () => expect(kinds("slide-up")).toEqual(["word:slide-up"]));
  it('"text" in quotes becomes a string without the quotes', () => expect(kinds('"Hello"')).toEqual(["string:Hello"]));
  it("curly quotes from documents work too", () => expect(kinds("“Hi there”")).toEqual(["string:Hi there"]));
  it("numbers are read, with decimals", () => {
    const [a, b] = lex("24 1.5").tokens;
    expect(a!.num).toBe(24);
    expect(b!.num).toBe(1.5);
  });
  it("24px keeps its unit so the validator can explain it later", () => {
    const t = lex("24px").tokens[0]!;
    expect(t.type).toBe("number");
    expect(t.unit).toBe("px");
  });
  it("# starts a color: #00C9A7", () => expect(kinds("#00c9a7")).toEqual(["hex:#00C9A7"]));
  it("if, not, and, or, is are keywords", () =>
    expect(kinds("if not and or is")).toEqual(["keyword:if", "keyword:not", "keyword:and", "keyword:or", "keyword:is"]));
});

describe("Lexer: the 12 symbols", () => {
  for (const s of ["(", ")", "{", "}", "[", "]", "→", ",", "|", ":"]) {
    it(`reads the symbol ${s}`, () => expect(kinds(s)).toEqual([`symbol:${s}`]));
  }
  it("-> is the same as →", () => expect(kinds("->")).toEqual(["symbol:→"]));
  it("Home→/apps splits into name, arrow, slash, word", () =>
    expect(kinds("Home→/apps")).toEqual(["component:Home", "symbol:→", "op:/", "word:apps"]));
});

describe("Lexer: comments, lines and columns", () => {
  it("-- starts a comment that Flash skips", () => expect(kinds('Title("Hi")  -- the big heading')).toEqual(["component:Title", "symbol:(", "string:Hi", "symbol:)"]));
  it("the editor can ask for comments so it can gray them out", () =>
    expect(kinds2("x -- note")).toEqual(["word:x", "comment:-- note"]));
  it("every token has a line and a column", () => {
    const t = lex('count is 0\n  Title("Hi")').tokens;
    expect(t.map((x) => [x.line, x.col])).toEqual([[1, 1], [1, 7], [1, 10], [2, 3], [2, 8], [2, 9], [2, 13]]);
  });
  it("remembers how far each line is indented", () =>
    expect(lex('Card\n  Title("A")\n    x').tokens.filter((t) => t.newline).map((t) => t.indent)).toEqual([0, 2, 4]));
  it("marks the first token on each line", () => {
    const t = lex("a b\nc").tokens;
    expect(t.map((x) => x.newline)).toEqual([true, false, true]);
  });
  it("is Unicode-safe: an emoji counts as one column", () => {
    const t = lex('"👋" x').tokens;
    expect(t[1]!.col).toBe(5);
    expect(t[1]!.start).toBe(5); // editor offsets stay in UTF-16
  });
  it("accepts names in any language", () => expect(kinds("Título café")).toEqual(["component:Título", "word:café"]));
});

describe("Lexer: mistakes in plain English", () => {
  const msg = (src: string) => lex(src).errors.map((e) => e.message);
  it("a missing closing quote", () => expect(msg('Title("Hi)')).toEqual(['Line 1: This text is missing its closing quote ". Add " at the end of the text.']));
  it("= instead of is", () => expect(msg("count = 0")).toEqual(["Line 1: Glide uses the word is instead of =. Write count is 0."]));
  it("a broken color", () => expect(msg("{#12}")[0]).toContain('"#12" isn\'t a color'));
  it("an unknown symbol, with its line", () => expect(msg("a\nb @")).toEqual(['Line 2: I don\'t understand the symbol "@" here.']));
  it("keeps going after a mistake so the editor can still color the rest", () => {
    const r = lex('x @ Title("Hi")');
    expect(r.errors).toHaveLength(1);
    expect(r.tokens.some((t) => t.value === "Title")).toBe(true);
  });
});
