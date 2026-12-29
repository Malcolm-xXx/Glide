// Flash parser: turns tokens into a syntax tree (see ast.ts).
// On a mistake it stops and explains it in plain English with the line number.
// (Batch 3 adds the full validator: unknown names, px sizes, typos.)

import type * as A from "./ast";
import { lex, type FlashError, type Token } from "./lexer";

/** Words in { } that can be followed by how strong they are: {teal 70%}, {bold 40%}. */
export const COLORS = ["teal", "amber", "red", "blue", "purple", "coral", "green", "pink", "gray", "white", "black"];
const STRONG = new Set([...COLORS, "bold"]);
/** Words in { } that need an answer after a colon, and one that shows how. */
const ANSWERED: Record<string, string> = { size: "size: 30", space: "space: 20", move: "move: left 20" };

export class ParseError extends Error {
  constructor(public readonly error: FlashError) {
    super(error.message);
  }
}

export interface ParseResult {
  program: A.Program | null;
  errors: FlashError[];
  tokens: Token[];
}

const CLOSE: Record<string, string> = { "(": ")", "{": "}", "[": "]" };

/** The 15 components, plus Glide 3D (Model, Scene, Light, Camera), Data, Choice, Stars, Steps, Meter, Video and Link. Written alone, like `Card` or `Divider`, they still mean the component. */
export const COMPONENTS = new Set([
  "Screen", "Nav", "Card", "Title", "Text", "Button", "Image", "Badge", "Input",
  "List", "Toggle", "Divider", "Loader", "Toast", "Sheet", "Model", "Scene", "Light", "Camera", "Data", "Choice", "Stars", "Steps", "Meter", "Video", "Upload", "Otherwise", "Run", "Link", "Slides", "Notify", "Every", "Swipe", "Find",
]);

/** A component line plus the lines indented under it. */
interface Block { indent: number; owner?: A.Call; line: number }

/** How a token reads in an error message. */
function show(t: Token | undefined): string {
  if (!t) return "the end of the file";
  switch (t.type) {
    case "string": return `the text "${t.value}"`;
    case "number": return `the number ${t.value}`;
    case "hex": return `the color ${t.value}`;
    case "component": return t.value;
    case "word":
    case "keyword": return `the word "${t.value}"`;
    default: return `"${t.value}"`;
  }
}

class Parser {
  private i = 0;
  /** The built-in components, plus the names your own Part(…) and Action(…) lines make, so they read the same way. */
  private known = new Set(COMPONENTS);
  constructor(private readonly tokens: Token[], private readonly source: string) {
    tokens.forEach((t, i) => {
      const named = tokens[i + 2];
      if (t.type === "component" && (t.value === "Part" || t.value === "Action") && tokens[i + 1]?.value === "(" && named?.type === "component") this.known.add(named.value);
    });
  }

  // ── Cursor helpers ───────────────────────────────────────
  private peek(k = 0) { return this.tokens[this.i + k]; }
  private next() { return this.tokens[this.i++]!; }
  private eof() { return this.i >= this.tokens.length; }
  private is(type: Token["type"], value?: string, k = 0) {
    const t = this.peek(k);
    return !!t && t.type === type && (value === undefined || t.value === value);
  }
  private sym(v: string, k = 0) { return this.is("symbol", v, k); }
  private kw(v: string, k = 0) { return this.is("keyword", v, k); }
  /** A word followed by `:`, like `hint:` or `then:`. */
  private labelAhead(k = 0) { return (this.is("word", undefined, k) || this.is("component", undefined, k)) && this.sym(":", k + 1); }
  /** True when the token at k touches the previous one (no space between). */
  private touching(k = 0) {
    const a = this.tokens[this.i + k - 1], b = this.peek(k);
    return !!a && !!b && a.end === b.start;
  }

  private fail(message: string, at: Token | undefined = this.peek()): never {
    const last = this.tokens[this.tokens.length - 1];
    const t = at ?? last;
    const line = t ? (at ? t.line : this.lineAtEnd()) : 1;
    throw new ParseError({
      message: `Line ${line}: ${message}`,
      line,
      col: at ? at.col : 1,
      start: at ? at.start : this.source.length,
      end: at ? at.end : this.source.length,
    });
  }
  private lineAtEnd() { return this.source.split("\n").length; }

  private pos(t: Token): A.Pos { return { line: t.line, col: t.col, start: t.start, end: t.end }; }
  private finish<T extends A.Pos>(node: T): T {
    const prev = this.tokens[this.i - 1];
    if (prev && prev.end > node.end) node.end = prev.end;
    return node;
  }

  // ── File ─────────────────────────────────────────────────
  /** Bare components written without ( ), like `Card` or `→ Sheet`. */
  private bare = new WeakSet<A.Call>();
  /** The components whose indented lines we're inside, outermost first. */
  private open: Block[] = [];
  /** The block that just ended, so a badly lined-up line after it can be explained. */
  private closed: Block | undefined;

  program(): A.Program {
    const indent = this.peek()?.indent ?? 0;
    this.open.push({ indent, line: 1 });
    const body = this.block(indent);
    return { kind: "Program", body, line: 1, col: 1, start: 0, end: this.source.length };
  }

  /**
   * Lines that line up at the same indent are siblings. A line indented further
   * than the one above goes inside it. This is how Glide code becomes a tree.
   */
  private block(indent: number): A.Statement[] {
    const body: A.Statement[] = [];
    while (!this.eof()) {
      if (this.sym(",")) { this.next(); continue; }
      const t = this.peek()!;
      const at = t.newline ? t.indent ?? 0 : indent;
      if (at < indent) break; // back out to the parent
      if (at > indent) this.misaligned(t, indent);
      this.closed = undefined;
      const from = this.i;
      const stmt = this.statement();
      body.push(stmt);
      const nx = this.peek();
      if (nx && !nx.newline && !(nx.type === "symbol" && nx.value === ",")) {
        if (nx.type === "symbol" && (nx.value === ")" || nx.value === "}" || nx.value === "]"))
          this.fail(`There's an extra ${nx.value} here with nothing to close.`, nx);
        this.fail(`I didn't expect ${show(nx)} here. Start it on a new line, or put a comma before it.`, nx);
      }
      // an if on its own line that belongs further out, or has lines under it, would quietly go onto the line above
      const deeper = !!nx && nx.newline && (nx.indent ?? 0) > indent;
      let inside = 0;
      const lone = this.tokens.slice(from, this.i).find((x) => {
        if (x.type === "symbol") inside += "([{".includes(x.value) ? 1 : ")]}".includes(x.value) ? -1 : 0;
        return !inside && x.type === "keyword" && x.value === "if" && x.newline && ((x.indent ?? 0) < indent || (deeper && x.indent === indent));
      });
      if (lone) this.fail(`An if goes at the end of the line it's for, like Text("Hi") if signedIn. To show several things together, put them inside a Card {clear} and write the if after it.`, lone);
      // lines indented under this one go inside it
      if (nx && nx.newline && (nx.indent ?? 0) > indent) {
        const owner = this.childOwner(stmt);
        if (!owner) {
          const meant = (stmt as A.Expr).kind === "Ref" && t.type === "word" ? this.meant(t.value) : undefined;
          if (meant) this.fail(`The ${meant[0]} should be a capital letter: ${meant}, not ${t.value}.`, t);
          const what = stmt.kind === "State" || stmt.kind === "Rule" || stmt.kind === "Setting" ? `"${stmt.name}"` : `line ${t.line}`;
          this.fail(`Line ${nx.line} is indented, but ${what} isn't a component, so nothing can go inside it. Move line ${nx.line} back to line up with line ${t.line}.`, nx);
        }
        this.open.push({ indent: nx.indent!, owner, line: t.line });
        owner.inner ??= owner.args.length;
        owner.args.push(...(this.block(nx.indent!) as A.Arg[]));
        this.closed = this.open.pop();
        owner.end = Math.max(owner.end, this.tokens[this.i - 1]!.end);
        if (owner !== stmt) stmt.end = Math.max(stmt.end, owner.end);
      }
    }
    return body;
  }

  /** Which component do indented lines belong to? `Button("x") → Sheet` gives them to the Sheet. */
  private childOwner(s: A.Statement): A.Call | null {
    if (s.kind !== "Call") return null;
    const a = s.action?.kind === "Chain" ? s.action.steps[s.action.steps.length - 1] : s.action;
    if (a?.kind === "Call" && this.bare.has(a)) return a;
    return s;
  }

  /** A line whose spacing matches none of the lines above it. */
  private misaligned(t: Token, indent: number): never {
    const at = t.indent ?? 0;
    const inner = this.closed; // the block we just left, which this line falls short of
    if (inner?.owner && inner.indent > at) {
      const unit = (n: number) => `${n} space${n === 1 ? "" : "s"}`;
      this.fail(`This line's spacing doesn't line up with the lines above. Use ${unit(inner.indent)} to put it inside ${inner.owner.name} (line ${inner.line}), or ${unit(indent)} to put it next to ${inner.owner.name}.`, t);
    }
    this.fail(`This line is indented more than the line above it, but it doesn't go inside anything. Line it up with the line above.`, t);
  }

  private statement(): A.Statement {
    const t = this.peek()!;
    if (t.type === "symbol" && (t.value === ")" || t.value === "}" || t.value === "]"))
      this.fail(`There's an extra ${t.value} here with nothing to close.`, t);
    // name: value
    if (this.labelAhead()) {
      this.next(); this.next();
      if (this.eof() || this.peek()!.newline) this.fail(`"${t.value}:" needs a value after it, like ${t.value}: "something".`, t);
      const value = this.join(true);
      return this.finish({ kind: "Setting", name: t.value, value, ...this.pos(t) });
    }
    // remember x is value, remember x is value each day: kept on the phone
    if (this.is("word", "remember") && !this.kw("is", 1) && !this.kw("if", 1)) {
      const word = this.next(), name = this.peek();
      if (!name || name.newline || name.type !== "word" || !this.kw("is", 1)) this.fail(`remember keeps a value on the phone, so set the value up after it, like remember count is 0.`, word);
      this.next(); const isTok = this.next();
      if (this.eof() || this.peek()!.newline) this.fail(`"${name.value} is" needs a value after it, like remember ${name.value} is 0.`, isTok);
      const value = this.join(true);
      const daily = this.is("word", "each") && this.is("word", "day", 1) && !this.peek()!.newline;
      if (daily) { this.next(); this.next(); }
      return this.finish({ kind: "State", name: name.value, value, kept: daily ? "day" : "always", ...this.pos(name) });
    }
    // x is value
    if (t.type === "word" && this.kw("is", 1)) {
      this.next(); const isTok = this.next();
      if (this.eof() || this.peek()!.newline) this.fail(`"${t.value} is" needs a value after it, like ${t.value} is 0.`, isTok);
      const value = this.join(true);
      return this.finish({ kind: "State", name: t.value, value, ...this.pos(t) });
    }
    // won if a is b: a value that works itself out (only at the start of a line, outside every Screen)
    if (t.type === "word" && this.kw("if", 1) && this.open.length === 1 && t.value !== "true" && t.value !== "false" && !t.value.includes(".")) {
      this.next(); const ifTok = this.next();
      if (this.eof() || this.peek()!.newline) this.fail(`"${t.value} if" needs a condition after it, like ${t.value} if count is 10.`, ifTok);
      return this.finish({ kind: "Rule", name: t.value, when: this.condition(), ...this.pos(t) });
    }
    return this.item(true) as A.Call | A.Item;
  }

  /** A value plus what it does and when: `Button("Go"){teal} → /apps if signedIn`. */
  private item(top: boolean): A.Expr | A.Item {
    const first = this.peek()!;
    const value = this.join(top);
    let action: A.Action | undefined;
    let condition: A.Condition | undefined;
    if (this.sym("→")) action = this.action(top);
    if (this.kw("if")) {
      const ifTok = this.next();
      if (this.eof() || (top && this.peek()!.newline)) this.fail(`"if" needs a condition after it, like if signedIn.`, ifTok);
      condition = this.condition();
    }
    if (!action && !condition) return value;
    if (value.kind === "Call") {
      if (action) value.action = action;
      if (condition) value.condition = condition;
      return this.finish(value);
    }
    return this.finish({ kind: "Item", value, action, condition, ...this.pos(first) });
  }

  // ── Values ───────────────────────────────────────────────
  /** Can the next token start another piece of joined text? */
  private canJoin(top: boolean) {
    const t = this.peek();
    if (!t || (top && t.newline)) return false;
    if (this.labelAhead()) return false;
    if (t.value === "(" && t.type === "symbol") return !this.touching(); // "₦" (bill / people): a sum beside words
    if (t.type === "component") return !this.sym("(", 1); // a new component needs a comma
    if (t.type === "word") return !(t.value === "each");
    return t.type === "string" || t.type === "number" || t.type === "hex";
  }

  /** Text joined by sitting side by side: `"Hello, " name | "friend"`. */
  private join(top: boolean): A.Expr {
    const first = this.peek()!;
    const parts = [this.fallback()];
    while (parts[parts.length - 1]!.kind !== "Call" && this.canJoin(top)) parts.push(this.fallback());
    if (parts.length === 1) return parts[0]!;
    return this.finish({ kind: "Join", parts, ...this.pos(first) });
  }

  private fallback(): A.Expr {
    const first = this.peek()!;
    let value = this.additive();
    while (this.sym("|")) {
      const bar = this.next();
      if (this.eof() || this.sym(",") || this.sym(")")) this.fail(`"|" means "or, if missing". Put what to use instead after it, like name | "friend".`, bar);
      const fb = this.additive();
      value = this.finish({ kind: "Fallback", value, fallback: fb, ...this.pos(first) });
    }
    return value;
  }

  private additive(): A.Expr {
    const first = this.peek()!;
    let left = this.multiplicative();
    while (this.is("op", "+") || this.is("op", "-")) {
      const op = this.next().value as "+" | "-";
      const right = this.multiplicative();
      left = this.finish({ kind: "Math", op, left, right, ...this.pos(first) });
    }
    return left;
  }

  private multiplicative(): A.Expr {
    const first = this.peek()!;
    let left = this.unary();
    while (this.is("op", "*") || this.is("op", "/")) {
      const op = this.next().value as "*" | "/";
      const right = this.unary();
      left = this.finish({ kind: "Math", op, left, right, ...this.pos(first) });
    }
    return left;
  }

  private unary(): A.Expr {
    if (this.is("op", "-")) {
      const t = this.next();
      return this.finish({ kind: "Negate", value: this.unary(), ...this.pos(t) });
    }
    return this.primary();
  }

  private primary(): A.Expr {
    const t = this.peek();
    if (!t) this.fail(`The file ends too early. I expected a value (like "text", a number or a name).`, undefined);
    switch (t.type) {
      case "string": this.next(); return { kind: "Text", value: t.value, ...this.pos(t) };
      case "number": this.next(); return { kind: "Number", value: t.num!, unit: t.unit, raw: t.value, ...this.pos(t) };
      case "hex": this.next(); return { kind: "Color", value: t.value, ...this.pos(t) };
      case "component":
        if (this.sym("(", 1)) return this.call();
        if (this.known.has(t.value)) return this.bareCall();
        return this.ref();
      case "word": return this.ref();
      case "symbol":
        if (t.value === "(") {
          const open = this.next();
          const inner = this.join(false);
          this.expectClose(open, "(");
          return inner;
        }
        if (t.value === "→") this.fail(`"→" needs something before it, like Button("Go") → /apps.`, t);
        if (t.value === ")" || t.value === "}" || t.value === "]") this.fail(`I expected a value before this ${t.value}.`, t);
        break;
      case "keyword":
        this.fail(`"${t.value}" can't be used as a value here. It only works in a condition, like Badge("New") if app.isNew.`, t);
    }
    this.fail(`I expected a value here (like "text", a number or a name), but found ${show(t)}.`, t);
  }

  /** The component a word would be with a capital letter: card is Card. */
  private meant(word: string) { return [...this.known].find((n) => n.toLowerCase() === word.toLowerCase()); }

  /** `count`, `app.name`, `install[app]` */
  private ref(): A.Ref {
    const t = this.next();
    // screen(Home), titel("Hi"): a small letter where a component goes
    if (t.type === "word" && this.sym("(") && this.touching()) {
      const meant = this.meant(t.value);
      this.fail(meant ? `The ${meant[0]} should be a capital letter: ${meant}, not ${t.value}.` : `The ${t.value[0]!.toUpperCase()} in "${t.value}" should be a capital letter, like the T in Title("Hi").`, t);
    }
    const node: A.Ref = { kind: "Ref", path: t.value.split("."), ...this.pos(t) };
    if (this.sym("[") && this.touching()) {
      const open = this.next();
      node.with = this.join(false);
      this.expectClose(open, "[");
    }
    return this.finish(node);
  }

  private expectClose(open: Token, opener: string, owner?: string) {
    const want = CLOSE[opener]!;
    const t = this.peek();
    if (t && t.type === "symbol" && t.value === want) { this.next(); return; }
    const what = owner ? `${owner}${opener}` : opener;
    if (!t) this.fail(`This ${what} on line ${open.line} is never closed. Add a ${want} to finish it.`, open);
    if (t.type === "symbol" && (t.value === ")" || t.value === "}" || t.value === "]"))
      this.fail(`I expected ${want} to close the ${what} from line ${open.line}, but found ${t.value}.`, t);
    this.fail(`Put a comma before ${show(t)}, or a ${want} to close the ${what} from line ${open.line}.`, t);
  }

  // ── Components ───────────────────────────────────────────
  private call(): A.Call {
    const name = this.next();
    const open = this.next(); // (
    const node: A.Call = { kind: "Call", name: name.value, args: [], ...this.pos(name) };
    while (!this.sym(")")) {
      if (this.eof()) this.fail(`This ${name.value}( on line ${open.line} is never closed. Add a ) to finish it.`, open);
      if (this.sym(",")) {
        const c = this.next();
        if (node.args.length === 0 && !node.each) this.fail(`There's a comma with nothing before it inside ${name.value}( ).`, c);
        this.fail(`There are two commas in a row here. Remove one.`, c);
      }
      if (this.is("word", "each") && !node.each && node.args.length === 0) node.each = this.each();
      else node.args.push(this.arg());
      if (this.sym(",")) { this.next(); continue; } // trailing commas are fine
      if (!this.sym(")")) this.expectClose(open, "(", name.value);
    }
    this.next(); // )
    if (this.sym("{")) node.styles = this.styles();
    return this.finish(node);
  }

  /** `Card` or `Divider` written without ( ): the same component, with nothing in brackets. */
  private bareCall(): A.Call {
    const name = this.next();
    const node: A.Call = { kind: "Call", name: name.value, args: [], ...this.pos(name) };
    this.bare.add(node);
    if (this.sym("{")) node.styles = this.styles();
    return this.finish(node);
  }

  private arg(): A.Arg {
    if (this.labelAhead()) return this.named(false);
    return this.item(false);
  }

  private named(top: boolean): A.NamedArg {
    const t = this.next();
    const colon = this.next();
    if (this.eof() || this.sym(",") || this.sym(")") || this.sym("}")) this.fail(`"${t.value}:" needs a value after it.`, colon);
    const value = this.join(top);
    return this.finish({ kind: "NamedArg", name: t.value, value, ...this.pos(t) });
  }

  /** `each app in apps` */
  private each(): A.Each {
    const t = this.next();
    const item = this.peek();
    if (!item || item.type !== "word" || item.value.includes("."))
      this.fail(`"each" needs a name for one item, like each app in apps.`, item ?? t);
    this.next();
    if (!this.is("word", "in")) this.fail(`I expected "in" after each ${item.value}, like each ${item.value} in ${item.value}s.`, this.peek() ?? item);
    const inTok = this.next();
    if (!this.is("word")) this.fail(`"in" needs the name of a list after it, like each app in apps.`, this.peek() ?? inTok);
    const source = this.ref();
    let filter: A.Condition | undefined;
    if (this.kw("if")) {
      const ifTok = this.next();
      if (this.eof() || this.sym(")") || this.sym(",")) this.fail(`"if" needs something to check for each ${item.value}, like each ${item.value} in ${source.path.join(".")} if ${item.value}.name has search.`, ifTok);
      filter = this.condition();
    }
    return this.finish({ kind: "Each", item: item.value, source, filter, ...this.pos(t) });
  }

  /** `{large, bold, #00C9A7, animate: fade}` */
  private styles(): A.Style[] {
    const open = this.next();
    const out: A.Style[] = [];
    while (!this.sym("}")) {
      const t = this.peek();
      if (!t) this.fail(`This { on line ${open.line} is never closed. Add a } to finish it.`, open);
      if (this.sym(",")) this.fail(`There are two commas in a row here. Remove one.`, t);
      if (this.labelAhead()) out.push(this.named(false));
      else if (t.type === "word" && ANSWERED[t.value]) this.fail(`Put a colon after ${t.value} and say how much, like {${ANSWERED[t.value]}}.`, t);
      else if (t.type === "word" && (t.value === "top" || t.value === "bottom")) out.push(this.corner());
      else if (t.type === "word" || t.type === "component") {
        const word = this.ref();
        const next = this.peek();
        if ((t.value === "left" || t.value === "right") && next?.type === "word" && (next.value === "top" || next.value === "bottom")) this.fail(`Say ${next.value} first: {${next.value} ${t.value}}.`, t);
        if (STRONG.has(word.path.join("."))) this.strength(word);
        out.push(word);
      }
      else if (t.type === "hex") { const color = this.primary() as A.Color; this.strength(color); out.push(color); }
      else if (t.type === "number" || t.type === "string") out.push(this.primary() as A.Style);
      else if (t.type === "symbol" && (t.value === ")" || t.value === "]"))
        this.fail(`I expected } to close the { from line ${open.line}, but found ${t.value}.`, t);
      else this.fail(`${show(t)} can't go inside { }. Use words like large, bold, teal or a color like #00C9A7.`, t);
      if (this.sym(",")) { this.next(); continue; }
      if (!this.sym("}")) this.expectClose(open, "{");
    }
    this.next();
    return out;
  }

  /** `{top right}`: two words that name one corner. */
  private corner(): A.Ref {
    const t = this.next(), side = this.peek();
    if (side?.type !== "word" || (side.value !== "left" && side.value !== "right")) this.fail(`Say which corner: {${t.value} left} or {${t.value} right}.`, t);
    this.next();
    return this.finish({ kind: "Ref", path: [`${t.value} ${side.value}`], ...this.pos(t) });
  }

  /** The 70% of `{teal 70%}`. */
  private strength(s: A.Ref | A.Color) {
    if (!this.is("number")) return;
    s.amount = this.primary() as A.NumberLit;
    s.end = s.amount.end;
  }

  // ── Actions ──────────────────────────────────────────────
  private action(top: boolean): A.Action {
    const arrow = this.next(); // →
    const first = this.single(top, arrow);
    const steps: A.SingleAction[] = [first];
    let caught: A.SingleAction | undefined;
    for (;;) {
      if (this.is("word", "then") && this.sym(":", 1)) {
        const t = this.next(); this.next();
        steps.push(this.single(top, t));
      } else if (this.is("word", "catch") && this.sym(":", 1) && !caught) {
        const t = this.next(); this.next();
        caught = this.single(top, t);
      } else break;
    }
    if (steps.length === 1 && !caught) return first;
    return this.finish({ kind: "Chain", steps, catch: caught, ...this.pos(arrow) });
  }

  private single(top: boolean, after: Token): A.SingleAction {
    const t = this.peek();
    const what = after.value === "→" ? `"→"` : `"${after.value}:"`;
    if (!t || (top && t.newline) || this.sym(",") || this.sym(")"))
      this.fail(`${what} needs something to do after it, like /apps, back, or Toast("Saved").`, after);
    // → /detail[app]
    if (this.is("op", "/")) {
      this.next();
      let path = "/";
      while (this.touching() && (this.is("word") || this.is("component") || this.is("number") || this.is("op", "/") || this.is("op", "-"))) path += this.next().value;
      const node: A.Route = { kind: "Route", path, ...this.pos(t) };
      if (this.sym("[") && this.touching()) {
        const open = this.next();
        node.with = this.join(false);
        this.expectClose(open, "[");
      }
      return this.finish(node);
    }
    // → count is count + 1
    if (t.type === "word" && this.kw("is", 1)) {
      this.next(); const isTok = this.next();
      if (this.eof() || (top && this.peek()!.newline)) this.fail(`"${t.value} is" needs a new value after it, like ${t.value} is 0.`, isTok);
      const value = this.join(top);
      return this.finish({ kind: "Set", target: t.value.split("."), value, ...this.pos(t) });
    }
    // → back
    if (this.is("word", "back") && !this.sym("[", 1)) { this.next(); return { kind: "Back", ...this.pos(t) }; }
    // → Toast("Saved"), Sheet(…)
    if (t.type === "component" && this.sym("(", 1)) return this.call();
    if (t.type === "component" && this.known.has(t.value)) return this.bareCall();
    // → install[app], → save
    if (t.type === "word") {
      const r = this.ref();
      return this.finish({ kind: "Do", name: r.path.join("."), with: r.with, ...this.pos(t) });
    }
    this.fail(`${what} needs something to do after it, like /apps, back, or Toast("Saved"). I found ${show(t)}.`, t);
  }

  // ── Conditions ───────────────────────────────────────────
  private condition(): A.Condition {
    const first = this.peek()!;
    let left = this.andCond();
    while (this.kw("or")) {
      const t = this.next();
      if (this.eof()) this.fail(`"or" needs something after it.`, t);
      left = this.finish({ kind: "Or", left, right: this.andCond(), ...this.pos(first) });
    }
    return left;
  }

  private andCond(): A.Condition {
    const first = this.peek()!;
    let left = this.notCond();
    while (this.kw("and")) {
      const t = this.next();
      if (this.eof()) this.fail(`"and" needs something after it.`, t);
      left = this.finish({ kind: "And", left, right: this.notCond(), ...this.pos(first) });
    }
    return left;
  }

  private notCond(): A.Condition {
    if (this.kw("not")) {
      const t = this.next();
      if (this.eof()) this.fail(`"not" needs something after it, like if not app.installed.`, t);
      return this.finish({ kind: "Not", value: this.notCond(), ...this.pos(t) });
    }
    const first = this.peek()!;
    // any rock in rocks where rock.y is 12
    if (this.is("word", "any") && this.is("word", undefined, 1) && this.is("word", "in", 2)) {
      this.next(); const item = this.next(), inTok = this.next();
      if (!this.is("word")) this.fail(`"in" needs the name of a list after it, like any ${item.value} in ${item.value}s where ${item.value}.done.`, this.peek() ?? inTok);
      const source = this.ref();
      if (!this.is("word", "where")) this.fail(`any ${item.value} in ${source.path.join(".")} needs "where" and what to look for, like any ${item.value} in ${source.path.join(".")} where ${item.value}.done.`, this.peek() ?? item);
      this.next();
      return this.finish({ kind: "Any", item: item.value, source, where: this.andCond(), ...this.pos(first) });
    }
    const left = this.fallback();
    if (this.kw("is")) {
      const isTok = this.next();
      const negated = this.kw("not") ? (this.next(), true) : false;
      // left is more than 10, left is less than 10
      let than: "more" | "less" | undefined;
      if ((this.is("word", "more") || this.is("word", "less")) && this.is("word", "than", 1)) { than = this.next().value as "more" | "less"; this.next(); }
      if (this.eof()) this.fail(`"is" needs something to compare with, like if count is 0.`, isTok);
      return this.finish({ kind: "Is", left, right: this.fallback(), negated, ...(than ? { than } : {}), ...this.pos(first) });
    }
    if (this.kw("has")) {
      const t = this.next();
      if (this.eof()) this.fail(`"has" needs something after it, like if app.name has search.`, t);
      return this.finish({ kind: "Has", left, right: this.fallback(), ...this.pos(first) });
    }
    return this.finish({ kind: "Truthy", value: left, ...this.pos(first) });
  }
}

/** Read Glide source into a syntax tree. Never throws: problems come back in `errors`. */
export function parse(source: string): ParseResult {
  const { tokens, errors } = lex(source);
  if (errors.length) return { program: null, errors, tokens };
  try {
    return { program: new Parser(tokens, source).program(), errors: [], tokens };
  } catch (e) {
    if (e instanceof ParseError) return { program: null, errors: [e.error], tokens };
    throw e;
  }
}
