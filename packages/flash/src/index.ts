// Flash: the Glide compiler. Batch 2 = reading Glide (lexer + parser). Batch 3 = checking it (validator).
// No Node-only APIs here: Flash runs in the browser (Studio) as well as in the CLI.

import { parse } from "./parser";
import { validate, type Problem, type Use, type Decl } from "./validator";
import type { Program } from "./ast";
import type { Token } from "./lexer";

export { lex, KEYWORDS, SYMBOLS } from "./lexer";
export type { Token, TokenType, FlashError, LexResult } from "./lexer";
export { parse, ParseError, COMPONENTS } from "./parser";
export type { ParseResult } from "./parser";
export { validate, suggest, SIZES, COLORS, STYLE_WORDS, ANIMATIONS, SETTINGS } from "./validator";
export type { Problem, Use, Decl, CheckReport } from "./validator";
export { explainToken, SYMBOL_HELP, KEYWORD_HELP, COMPONENT_HELP, WORD_HELP } from "./help";
export { outline, printOutline } from "./outline";
export type { Outline } from "./outline";
export type * from "./ast";

export interface CheckResult {
  /** The tree, or null if the parser got stuck. */
  program: Program | null;
  tokens: Token[];
  /** Parse mistakes (always errors) or the validator's errors and warnings, in order. */
  problems: Problem[];
  uses: Use[];
  decls: Decl[];
  /** True when there are no errors (warnings are fine). */
  ok: boolean;
}

/** Read and check Glide source. Never throws. */
export function check(source: string): CheckResult {
  const r = parse(source);
  if (!r.program) {
    return { program: null, tokens: r.tokens, problems: r.errors.map((e) => ({ ...e, level: "error" as const })), uses: [], decls: [], ok: false };
  }
  const v = validate(r.program);
  return { program: r.program, tokens: r.tokens, ...v, ok: !v.problems.some((p) => p.level === "error") };
}
