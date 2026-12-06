// Flash lexer: turns Glide text into a list of tokens (words, symbols, text, numbers).
// It never throws. Problems become plain-English errors, and lexing carries on,
// so the Sandbox editor can still color everything around a mistake.
// Pure TypeScript with no Node APIs, so it runs in the browser too.

export type TokenType =
  | "component" // a capitalized name: Title, Button, Home
  | "word" //      a lowercase name: count, app.name, slide-up
  | "keyword" //   if, not, and, or, is
  | "string" //    "some text"
  | "number" //    24, 1.5, 24px (unit kept so the validator can complain)
  | "hex" //       #00C9A7
  | "symbol" //    ( ) { } [ ] → , | :
  | "op" //        + - * /
  | "comment" //  -- a note (only when asked for, e.g. by the editor)
  | "error"; //    something Flash could not read

export interface Token {
  type: TokenType;
  /** The token's text. For strings this is the text inside the quotes; for `->` it is "→". */
  value: string;
  /** 1-based line and column (columns count characters, so emoji count as one). */
  line: number;
  col: number;
  /** Offsets into the source (UTF-16, the same units editors use). */
  start: number;
  end: number;
  /** True when this is the first token on its line. */
  newline: boolean;
  /** First token on a line only: how many spaces (or tabs) come before it. */
  indent?: number;
  /** Numbers only. */
  num?: number;
  unit?: string;
}

export interface FlashError {
  message: string;
  line: number;
  col: number;
  start: number;
  end: number;
}

export interface LexResult {
  tokens: Token[];
  errors: FlashError[];
}

export const KEYWORDS = new Set(["if", "not", "and", "or", "is", "has"]);
export const SYMBOLS = new Set(["(", ")", "{", "}", "[", "]", "→", ",", "|", ":"]);

const isLetter = (c: string) => /^[\p{L}_]$/u.test(c);
const isUpper = (c: string) => /^\p{Lu}$/u.test(c);
const isWordChar = (c: string) => /^[\p{L}\p{N}_]$/u.test(c);
const isDigit = (c: string) => c >= "0" && c <= "9";
const isHex = (c: string) => /^[0-9a-fA-F]$/.test(c);
const isSpace = (c: string) => c === " " || c === "\t" || c === "\r" || c === "﻿" || c === " ";

const OPEN_QUOTES: Record<string, string> = { '"': '"', "“": "”" };

export function lex(source: string, options: { comments?: boolean } = {}): LexResult {
  const tokens: Token[] = [];
  const errors: FlashError[] = [];
  let i = 0; // UTF-16 offset
  let line = 1;
  let col = 1;
  let lineHasToken = false;
  let lineStart = 0; // offset where the current line begins
  let indentChar: string | null = null; // the first indented line decides: tabs or spaces

  // Read one full character (a whole emoji, not half of one).
  const at = (k: number) => {
    const cp = source.codePointAt(k);
    return cp === undefined ? "" : String.fromCodePoint(cp);
  };
  const advance = () => {
    const c = at(i);
    i += c.length;
    if (c === "\n") {
      lineStart = i;
      line++;
      col = 1;
      lineHasToken = false;
    } else col++;
    return c;
  };
  const checkIndent = (start: number, sLine: number) => {
    const ws = source.slice(lineStart, start);
    const hasTab = ws.includes("\t"), hasSpace = /[^\t]/.test(ws);
    if (hasTab && hasSpace) {
      errors.push({ message: `Line ${sLine}: The space at the start of this line mixes tabs and spaces. Use one or the other.`, line: sLine, col: 1, start: lineStart, end: start });
    } else if (ws.length) {
      const ch = hasTab ? "\t" : " ";
      if (indentChar === null) indentChar = ch;
      else if (ch !== indentChar) {
        const [used, other] = indentChar === "\t" ? ["tabs", "spaces"] : ["spaces", "tabs"];
        errors.push({ message: `Line ${sLine}: This line is indented with ${other}, but earlier lines use ${used}. Use ${used} here too.`, line: sLine, col: 1, start: lineStart, end: start });
      }
    }
    return ws.length;
  };
  const push = (type: TokenType, value: string, start: number, sLine: number, sCol: number, extra: Partial<Token> = {}) => {
    if (!lineHasToken) extra = { ...extra, indent: checkIndent(start, sLine) };
    tokens.push({ type, value, line: sLine, col: sCol, start, end: i, newline: !lineHasToken, ...extra });
    lineHasToken = true;
  };
  const fail = (message: string, start: number, sLine: number, sCol: number) => {
    errors.push({ message: `Line ${sLine}: ${message}`, line: sLine, col: sCol, start, end: Math.max(i, start + 1) });
    push("error", source.slice(start, Math.max(i, start + 1)), start, sLine, sCol);
  };

  while (i < source.length) {
    const c = at(i);
    const start = i, sLine = line, sCol = col;

    if (c === "\n" || isSpace(c)) { advance(); continue; }

    // -- a comment runs to the end of the line
    if (c === "-" && at(i + 1) === "-") {
      while (i < source.length && at(i) !== "\n") advance();
      if (options.comments) {
        tokens.push({ type: "comment", value: source.slice(start, i), line: sLine, col: sCol, start, end: i, newline: !lineHasToken });
      }
      continue;
    }

    // -> is the easy-to-type arrow
    if (c === "-" && at(i + 1) === ">") { advance(); advance(); push("symbol", "→", start, sLine, sCol); continue; }

    if (SYMBOLS.has(c)) { advance(); push("symbol", c, start, sLine, sCol); continue; }

    if (c === "+" || c === "-" || c === "*" || c === "/") { advance(); push("op", c, start, sLine, sCol); continue; }

    // "text" (straight or curly quotes)
    if (c in OPEN_QUOTES) {
      const close = OPEN_QUOTES[c]!;
      advance();
      let text = "";
      let closed = false;
      while (i < source.length) {
        const d = at(i);
        if (d === "\n") break;
        if (d === "\\" && (at(i + 1) === close || at(i + 1) === "\\")) { advance(); text += advance(); continue; }
        if (d === close || (close === "”" && d === '"')) { advance(); closed = true; break; }
        text += advance();
      }
      if (!closed) fail(`This text is missing its closing quote ${close}. Add ${close} at the end of the text.`, start, sLine, sCol);
      else push("string", text, start, sLine, sCol);
      continue;
    }

    // numbers: 24, 1.5, and 24px (the unit is kept for the validator)
    if (isDigit(c)) {
      while (isDigit(at(i))) advance();
      if (at(i) === "." && isDigit(at(i + 1))) { advance(); while (isDigit(at(i))) advance(); }
      const digits = source.slice(start, i);
      let unit: string | undefined;
      if (/^[a-zA-Z%]$/.test(at(i))) {
        const u = i;
        while (/^[a-zA-Z%]$/.test(at(i))) advance();
        unit = source.slice(u, i);
      }
      push("number", source.slice(start, i), start, sLine, sCol, { num: Number(digits), unit });
      continue;
    }

    // #hex colors
    if (c === "#") {
      advance();
      while (isWordChar(at(i))) advance();
      const digits = source.slice(start + 1, i);
      if (digits.length === 0) fail(`A # starts a color, like #00C9A7.`, start, sLine, sCol);
      else if (![...digits].every(isHex) || ![3, 6, 8].includes(digits.length))
        fail(`"#${digits}" isn't a color. Colors are # and 6 letters or digits from 0-9 and A-F, like #00C9A7.`, start, sLine, sCol);
      else push("hex", "#" + digits.toUpperCase(), start, sLine, sCol);
      continue;
    }

    // names: Title, count, app.name, slide-up
    if (isLetter(c)) {
      advance();
      for (;;) {
        const d = at(i);
        if (isWordChar(d)) { advance(); continue; }
        // a dot or dash joins two names: app.name, slide-up (but not -- or ->)
        if ((d === "." || d === "-") && isLetter(at(i + 1))) { advance(); continue; }
        break;
      }
      const text = source.slice(start, i);
      if (KEYWORDS.has(text)) push("keyword", text, start, sLine, sCol);
      else push(isUpper(c) ? "component" : "word", text, start, sLine, sCol);
      continue;
    }

    advance();
    if (c === "=") fail(`Glide uses the word is instead of =. Write count is 0.`, start, sLine, sCol);
    else if (c === "'") fail(`Text goes inside double quotes, like "Hello".`, start, sLine, sCol);
    else fail(`I don't understand the symbol "${c}" here.`, start, sLine, sCol);
  }

  return { tokens, errors };
}
