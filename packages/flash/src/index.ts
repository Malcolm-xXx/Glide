// Flash: the Glide compiler. Batch 2 = reading Glide (lexer + parser).
// No Node-only APIs here: Flash runs in the browser (Studio) as well as in the CLI.

export { lex, KEYWORDS, SYMBOLS } from "./lexer";
export type { Token, TokenType, FlashError, LexResult } from "./lexer";
export { parse, ParseError, COMPONENTS } from "./parser";
export type { ParseResult } from "./parser";
export { outline, printOutline } from "./outline";
export type { Outline } from "./outline";
export type * from "./ast";
