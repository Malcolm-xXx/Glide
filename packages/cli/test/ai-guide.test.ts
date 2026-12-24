import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@glide-dev/flash";

const guide = readFileSync(join(__dirname, "..", "templates", "AI.md"), "utf8").replace(/\r\n/g, "\n"); // Windows ends lines its own way
const examples = [...guide.matchAll(/```glide\n([\s\S]*?)```/g)].map((m) => m[1]!);

describe("The guide for AI tools", () => {
  it("has examples to check", () => expect(examples.length).toBeGreaterThan(5));
  it.each(examples.map((code, i) => [i + 1, code] as const))("example %i builds with no mistakes and no notes", (_, code) =>
    expect(compile(code, { format: "module" }).problems).toEqual([]));

  // the short pieces in the tables: each one goes in a Screen, with the values they mention set up
  const setUp = "count is 0\nname is \"\"\ndark is false\nsize is \"\"\nrating is 0\ndone is 0\non is false\napps is Data(\"apps.json\")\n";
  const pieces = [...guide.split("## Parts you can use")[1]!.split("**Looks")[0]!.matchAll(/`([A-Z][^`]*)`/g)].map((m) => m[1]!).filter((p) => p !== "Otherwise"); // only makes sense inside a List
  it.each(pieces)("%s", (piece) => {
    const inside = piece.startsWith("List") ? "\n    Text(app.name)" : "";
    expect(compile(`${setUp}Screen(Home)\n  ${piece}${inside}\nScreen(Next)\n  Text("Next")`, { format: "module" }).problems).toEqual([]);
  });
  it.each(['count = 0\nText(count)', 'count is 6\nText("x") if count > 5', 'a is 1\nScreen(Home)\n  if a is 1\n    Text("x")', 'items is ["a", "b"]\nText("x")', 'on is true\nButton("x") → on is not on', 'Text("x") {font-size: 20px}',
    'a is ""\nitems is Data("items.json")\nScreen(Home)\n  List(each i in items if i.name has a and (a is "All" or i.kind is a))\n    Text(i.name)'])(
    "what it says to avoid really is a mistake: %s", (code) => expect(compile(code, { format: "module" }).problems.some((p) => p.level === "error")).toBe(true));
  it("stays short enough for an AI to read every time", () => expect(guide.length).toBeLessThan(12_000));
});
