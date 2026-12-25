// Flash: the Glide compiler. Reads Glide (lexer + parser), checks it (validator), writes JavaScript (codegen).
// No Node-only APIs here: Flash runs in the browser (Sandbox) as well as in the CLI.

import { parse, COMPONENTS } from "./parser";
import { expandParts } from "./parts";
import { validate, type Problem, type Use, type Decl } from "./validator";
import type { Program } from "./ast";
import type { Token } from "./lexer";
import { generate, type CodegenOptions } from "./codegen";

export { lex, KEYWORDS, SYMBOLS } from "./lexer";
export type { Token, TokenType, FlashError, LexResult } from "./lexer";
export { parse, ParseError, COMPONENTS } from "./parser";
export type { ParseResult } from "./parser";
export { validate, suggest, SIZES, COLORS, STYLE_WORDS, ANIMATIONS, MOTION_WORDS, MOTIONS, SETTINGS } from "./validator";
export type { Problem, Use, Decl, CheckReport } from "./validator";
export { explainToken, SYMBOL_HELP, KEYWORD_HELP, COMPONENT_HELP, WORD_HELP } from "./help";
export { generate, ident } from "./codegen";
export { pages } from "./pages";
export type { Page } from "./pages";
export type { CodegenOptions } from "./codegen";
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
  const made = expandParts(r.program, COMPONENTS);
  const v = validate(r.program);
  v.problems.unshift(...made);
  return { program: r.program, tokens: r.tokens, ...v, ok: !v.problems.some((p) => p.level === "error") };
}

/** Read, check and turn Glide into JavaScript. `code` is null while there are errors. */
export function compile(source: string, options: CodegenOptions = {}): CheckResult & { code: string | null } {
  const r = check(source);
  return { ...r, code: r.ok && r.program ? generate(r.program, options) : null };
}
