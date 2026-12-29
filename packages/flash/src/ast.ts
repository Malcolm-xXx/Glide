// The Glide syntax tree. Every node knows where it came from (line, col, start, end),
// so later steps (validator, code ↔ screen links) can point back at your code.

export interface Pos {
  line: number;
  col: number;
  /** Offsets into the source (UTF-16). */
  start: number;
  end: number;
}

// ── The file ─────────────────────────────────────────────────
export interface Program extends Pos {
  kind: "Program"; body: Statement[];
  /** `Action(Confetti, from: "plugins/confetti/confetti.js")`: actions whose code is in a JavaScript file. */
  actions?: { name: string; from: string; line: number; needs?: string[] }[]; // needs: settings it takes from app.glide
}

/** `name: "Pulse Notes"` */
export interface Setting extends Pos { kind: "Setting"; name: string; value: Expr }
/** `count is 0`, `apps is Data("…")` */
/** `remember glasses is 0` keeps it on the phone; `… each day` at the end starts it again every day. */
export interface State extends Pos { kind: "State"; name: string; value: Expr; kept?: "always" | "day" }

/** `won if a is b and b is c`: a value that works itself out, true while the condition holds */
export interface Rule extends Pos { kind: "Rule"; name: string; when: Condition }

export type Statement = Setting | State | Rule | Call | Item;

// ── Components ───────────────────────────────────────────────
/** `Name(args){styles} → action if condition` */
export interface Call extends Pos {
  kind: "Call";
  name: string;
  /** `List(each app in apps, …)` */
  each?: Each;
  args: Arg[];
  styles?: Style[];
  action?: Action;
  condition?: Condition;
  /** Where the lines indented under it start in args (the ones before were written inside its ( )). */
  inner?: number;
}

/** Something that isn't a component but still does something: `Home → /`, `Text(x) if y` on a joined value. */
export interface Item extends Pos { kind: "Item"; value: Expr; action?: Action; condition?: Condition }

/** `hint: "Your name"`, `fallback: Error`, `animate: fade` */
export interface NamedArg extends Pos { kind: "NamedArg"; name: string; value: Expr }

/** `each app in apps` */
/** `each app in apps if app.name has search`: only the items the condition holds for */
export interface Each extends Pos { kind: "Each"; item: string; source: Ref; filter?: Condition }

export type Arg = Expr | Item | NamedArg;
export type Style = Ref | NumberLit | Color | TextLit | NamedArg;

// ── Values ───────────────────────────────────────────────────
export interface TextLit extends Pos { kind: "Text"; value: string }
export interface NumberLit extends Pos { kind: "Number"; value: number; unit?: string; raw: string }
/** `amount` holds the 70% of `{teal 70%}`, `{#00C9A7 70%}` and `{bold 40%}`: how strong. */
export interface Color extends Pos { kind: "Color"; value: string; amount?: NumberLit }
/** A name: `count`, `app.name`, `Home`, `placeholder.png`. `with` holds `[value]`. */
export interface Ref extends Pos { kind: "Ref"; path: string[]; with?: Expr; amount?: NumberLit }
/** Text joined by sitting side by side: `"You tapped " count " times"` */
export interface Join extends Pos { kind: "Join"; parts: Expr[] }
/** `name | "friend"`: use the right side if the left is missing */
export interface Fallback extends Pos { kind: "Fallback"; value: Expr; fallback: Expr }
export interface MathOp extends Pos { kind: "Math"; op: "+" | "-" | "*" | "/"; left: Expr; right: Expr }
export interface Negate extends Pos { kind: "Negate"; value: Expr }

export type Expr = TextLit | NumberLit | Color | Ref | Join | Fallback | MathOp | Negate | Call;

// ── Actions (after →) ────────────────────────────────────────
/** `→ /detail[app]` */
export interface Route extends Pos { kind: "Route"; path: string; with?: Expr }
/** `→ back` */
export interface Back extends Pos { kind: "Back" }
/** `→ count is count + 1` */
export interface SetValue extends Pos { kind: "Set"; target: string[]; value: Expr }
/** `→ install[app]`, `→ save` */
export interface Do extends Pos { kind: "Do"; name: string; with?: Expr }
/** `→ a then: b catch: c` */
export interface Chain extends Pos { kind: "Chain"; steps: SingleAction[]; catch?: SingleAction }

export type SingleAction = Route | Back | SetValue | Do | Call;
export type Action = SingleAction | Chain;

// ── Conditions (after if) ────────────────────────────────────
/** `count is 0`, `name is not ""` */
export interface Is extends Pos { kind: "Is"; left: Expr; right: Expr; negated: boolean; than?: "more" | "less" }
/** `app.name has search`: the text holds that text (any case), or the list holds that item */
export interface Has extends Pos { kind: "Has"; left: Expr; right: Expr }
export interface Not extends Pos { kind: "Not"; value: Condition }
export interface And extends Pos { kind: "And"; left: Condition; right: Condition }
export interface Or extends Pos { kind: "Or"; left: Condition; right: Condition }
/** A plain value used as a condition: `if signedIn` */
export interface Truthy extends Pos { kind: "Truthy"; value: Expr }

/** `any rock in rocks where rock.y is 12`: true when at least one of them fits. */
export interface Any extends Pos { kind: "Any"; item: string; source: Ref; where: Condition }
export type Condition = Is | Has | Not | And | Or | Truthy | Any;

export type Node =
  | Program | Statement | Setting | State | Rule | Call | Item | NamedArg | Each
  | Expr | Action | Condition;
