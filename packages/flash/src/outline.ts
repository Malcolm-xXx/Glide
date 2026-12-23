// A readable version of the syntax tree: short labels in plain English.
// Sandbox shows it as a collapsible tree; tests print it as text snapshots.

import type * as A from "./ast";

export interface Outline {
  /** What the node is, e.g. `Title`, `"Hi"`, `go to /apps`. */
  label: string;
  /** What kind of thing it is, in plain words, e.g. "component", "text". */
  note: string;
  line: number;
  col: number;
  start: number;
  end: number;
  children: Outline[];
}

const SIZES = new Set(["small", "normal", "large", "huge", "giant"]);
const COLORS = new Set(["teal", "amber", "red", "blue", "purple", "coral", "green", "pink", "gray", "white", "black"]);

/** Inside { }, words get a more helpful note: size, color or style. */
function styleOutline(s: A.Style): Outline {
  if (s.kind !== "Ref" || s.path.length !== 1) return outline(s);
  const w = s.path[0]!;
  return { ...outline(s), note: SIZES.has(w) ? "size" : COLORS.has(w) ? "color" : "style" };
}

const at = (n: A.Pos) => ({ line: n.line, col: n.col, start: n.start, end: n.end });
const group = (label: string, note: string, n: A.Pos, children: Outline[]): Outline => ({ label, note, ...at(n), children });

export function outline(n: A.Node): Outline {
  const o = (label: string, note: string, children: Outline[] = []): Outline => ({ label, note, ...at(n), children });
  switch (n.kind) {
    case "Program": return o("File", `${n.body.length} top-level part${n.body.length === 1 ? "" : "s"}`, n.body.map(outline));
    case "Setting": return o(`${n.name}:`, "app setting", [outline(n.value)]);
    case "State": return o(`${n.kept ? "remember " : ""}${n.name} is`, n.kept ? `a value kept on the phone${n.kept === "day" ? ", new each day" : ""}` : "a value that can change", [outline(n.value)]);
    case "Rule": return o(`${n.name} if`, "a value that works itself out", [outline(n.when)]);
    case "Call": {
      const kids: Outline[] = [];
      if (n.each) kids.push(outline(n.each));
      kids.push(...n.args.map(outline));
      if (n.styles?.length) kids.push(group("{ }", "looks like", n.styles[0]!, n.styles.map(styleOutline)));
      if (n.action) kids.push(group("→", "does", n.action, [outline(n.action)]));
      if (n.condition) kids.push(group("if", "only when", n.condition, [outline(n.condition)]));
      return o(n.name, "component", kids);
    }
    case "Item": {
      const kids = [outline(n.value)];
      if (n.action) kids.push(group("→", "does", n.action, [outline(n.action)]));
      if (n.condition) kids.push(group("if", "only when", n.condition, [outline(n.condition)]));
      return o("item", "a value that does something", kids);
    }
    case "NamedArg": return o(`${n.name}:`, "which is", [outline(n.value)]);
    case "Each": return o(`each ${n.item} in ${n.source.path.join(".")}`, "repeat for every item");
    case "Text": return o(JSON.stringify(n.value), "text");
    case "Number": return o(n.raw, n.unit ? `number with unit ${n.unit}` : "number");
    case "Color": return o(n.value, "color");
    case "Ref": return o(n.path.join("."), "name", n.with ? [group("[ ]", "with this value", n.with, [outline(n.with)])] : []);
    case "Join": return o("joined text", "pieces side by side", n.parts.map(outline));
    case "Fallback": return o("|", "or, if missing", [outline(n.value), outline(n.fallback)]);
    case "Math": return o(n.op, "math", [outline(n.left), outline(n.right)]);
    case "Negate": return o("-", "negative", [outline(n.value)]);
    case "Route": return o(`go to ${n.path}`, "screen", n.with ? [group("[ ]", "with this value", n.with, [outline(n.with)])] : []);
    case "Back": return o("back", "go back");
    case "Set": return o(`${n.target.join(".")} is`, "change a value", [outline(n.value)]);
    case "Do": return o(n.name, "action", n.with ? [group("[ ]", "with this value", n.with, [outline(n.with)])] : []);
    case "Chain": {
      const kids = n.steps.map((s, i) => group(i === 0 ? "first" : "then:", "step", s, [outline(s)]));
      if (n.catch) kids.push(group("catch:", "if it fails", n.catch, [outline(n.catch)]));
      return o("steps", "one after another", kids);
    }
    case "Is": return o(`${n.negated ? "is not" : "is"}${n.than ? ` ${n.than} than` : ""}`, "compare", [outline(n.left), outline(n.right)]);
    case "Has": return o("has", "compare", [outline(n.left), outline(n.right)]);
    case "Not": return o("not", "is not true", [outline(n.value)]);
    case "And": return o("and", "both", [outline(n.left), outline(n.right)]);
    case "Or": return o("or", "either", [outline(n.left), outline(n.right)]);
    case "Any": return o(`any ${n.item} in`, "at least one of a list fits", [outline(n.source), outline(n.where)]);
    case "Truthy": return outline(n.value);
  }
}

/** Print an outline as indented text (used for snapshots). */
export function printOutline(node: Outline, depth = 0): string {
  const line = `${"  ".repeat(depth)}${node.label}  · ${node.note}  (line ${node.line})`;
  return [line, ...node.children.map((c) => printOutline(c, depth + 1))].join("\n");
}
