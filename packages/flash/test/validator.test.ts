import { describe, it, expect } from "vitest";
import { check, suggest } from "../src/index";
import referenceHome from "../examples/reference-home.glide?raw";
import studioHome from "../examples/studio-home.glide?raw";
import studioSettings from "../examples/studio-settings.glide?raw";
import counter from "../examples/counter.glide?raw";
import twoScreens from "../examples/two-screens.glide?raw";
import gem from "../examples/gem.glide?raw";
import space from "../examples/space.glide?raw";

const all = (src: string) => check(src).problems.map((p) => `${p.level}: ${p.message}`);
const one = (src: string) => {
  const p = check(src).problems;
  expect(p).toHaveLength(1);
  return `${p[0]!.level}: ${p[0]!.message}`;
};

describe("Validator: the real screens are clean", () => {
  it("the Home sample has no problems (install[app] is real now)", () => expect(all(studioHome)).toEqual([]));
  it("the Settings sample has no problems (Toggle sets up its own value)", () => expect(all(studioSettings)).toEqual([]));
  it("the Counter sample has no problems", () => expect(all(counter)).toEqual([]));
  it("the Three screens sample has no problems", () => expect(all(twoScreens)).toEqual([]));
  it("the 3D sample has no problems", () => expect(all(gem)).toEqual([]));
  it("the 3D Scene sample has no problems", () => expect(all(space)).toEqual([]));
  it("the old bracket-style screen has no problems", () => expect(all(referenceHome)).toEqual([]));
});

describe("Validator: did you mean…?", () => {
  it("a misspelled component", () => expect(one('Buton("Go")')).toBe('error: Line 1: I don\'t know "Buton". Did you mean Button?'));
  it("a lowercase-ish typo still finds it", () => expect(one('Titel("Hi")')).toBe('error: Line 1: I don\'t know "Titel". Did you mean Title?'));
  it("a component that is nothing like any other lists them all", () =>
    expect(one('Spaceship("Go")')).toContain('I don\'t know "Spaceship". The components are Screen, Nav,'));
  it("a misspelled value", () => expect(one('count is 0\nText(cout)')).toBe('error: Line 2: I can\'t find "cout". Did you mean count?'));
  it("a misspelled style word", () => expect(one('Title("Hi") {lrage}')).toBe('error: Line 1: I don\'t know the style word "lrage". Did you mean large?'));
  it("a misspelled animation", () =>
    expect(one('Card {animate: slideup}')).toBe('error: Line 1: I don\'t know the animation "slideup". Did you mean slide-up? Use fade, slide-up and pop.'));
  it("words in no part say where they go, instead of stopping the build with a crash", () => {
    expect(one('App "Water"')).toBe('error: Line 1: To name your app, write name: "Water".');
    expect(one('"Hello"')).toBe('error: Line 1: This line doesn\'t say how to show "Hello". Put it in a part, like Text("Hello").');
    expect(one("5")).toContain("This line doesn't do anything yet.");
    expect(one('Screen(Home)\n  "Hello"')).toContain('Line 2: This line doesn\'t say how to show "Hello".');
    expect(one('Screen(Home)\n  Card\n    Hello "you"')).toContain('Line 3: This line doesn\'t say how to show "you".');
    expect(all('Screen(Home)\n  List\n    "Milk"\n    Account → /')).toEqual([]);
  });
  it("a misspelled setting", () => expect(one('nmae: "Pulse"')).toContain('I don\'t know the setting "nmae:". Did you mean name:?'));
  it("suggest stays quiet when nothing is close", () => expect(suggest("zebra", ["Button", "Title"])).toBeUndefined());
});

describe("Words with a number: size:, space:, move: and percent", () => {
  const says = (looks: string, part = 'Text("Hi")') => all(`${part} {${looks}}`).join(" ");
  it("the good ones, on their own and together", () => {
    for (const ok of ["size: 30", "size: 150%", "teal 70%", "bold 40%", "#FF8800 50%", "left", "center", "right", "space: 20", "space: 0", "move: left 20", "move: left 20, move: up 5", "size: 30, teal 70%, center", "30"]) expect([ok, says(ok)]).toEqual([ok, ""]);
  });
  it("a forgotten colon or %", () => {
    expect(says("size 30")).toContain("Put a colon after size and say how much, like {size: 30}.");
    expect(says("move left 20")).toContain("{move: left 20}");
    expect(says("teal 70")).toContain("Did you mean {teal 70%}?");
    expect(says("bold 40")).toContain("Did you mean {bold 40%}?");
    expect(says("150%")).toContain("Say what the 150% is for, like {size: 150%}.");
  });
  it("corners: two words, one place", () => {
    for (const ok of ["top left", "top right", "bottom left", "bottom right, teal"]) expect([ok, says(ok)]).toEqual([ok, ""]);
    expect(says("top")).toContain("Say which corner: {top left} or {top right}.");
    expect(says("right top")).toContain("Say top first: {top right}.");
    expect(says("top-right")).toContain("Did you mean top right?");
    expect(says("top right, left")).toContain("Keep {top right} or {left}, not both.");
    expect(all('Text("Hi") {top left, bottom right}')).toHaveLength(1);
    expect(says("top left", "Meter(3, of: 5)")).toContain("Put it on a Card {top left} around it.");
  });
  it("answers that don't fit", () => {
    expect(says("size: big")).toContain("size: needs a number");
    expect(says("size: large")).toContain("Write {large}.");
    expect(says("size: 24px")).toContain("Write {size: 24}.");
    expect(says("size: 0")).toContain("from 1 to 1000");
    expect(says("teal 120%")).toContain("teal goes from 1% to 100%");
    expect(says("space: 20%")).toContain("Write {space: 20}.");
    expect(says("move: 20")).toContain("left, right, up or down");
    expect(says("move: left")).toContain("Say how far to move it");
    expect(says("center", "Toggle(\"Dark\", on)")).toContain("center puts words, a Button or a picture on one side");
  });
});

describe("Validator: sizes and styles", () => {
  it("px is never needed", () => expect(one('Title("Hi") {24px}')).toBe("error: Line 1: Sizes don't use px. Write {size: 24} or {large}."));
  it("other units too", () => expect(one('Title("Hi") {2em}')).toBe("error: Line 1: Sizes are plain numbers in Glide. Write {size: 2} instead of {2em}."));
  it("plain numbers, colors and words are fine", () => expect(all('Title("Hi") {20, #00C9A7, teal, bold, huge}')).toEqual([]));
  it("style words go without quotes", () => expect(one('Title("Hi") {"bold"}')).toBe('error: Line 1: Style words go without quotes. Write {bold}, not {"bold"}.'));
  it("ghost only works on a Button", () => expect(one('Title("Hi") {ghost}')).toContain("ghost only changes how a Button looks"));
  it("3 animations on one screen gets a gentle warning", () => {
    const src = 'Screen(Home)\n  Card {animate: fade}\n  Card {animate: pop}\n  Card {animate: slide-up}';
    expect(one(src)).toBe("warning: Line 4: This screen now has 3 animations. More than 2 at once can feel busy, so think about removing one.");
  });
  it("2 animations are fine", () => expect(all('Card {animate: fade}\nCard {animate: pop}')).toEqual([]));
});

describe("Validator: values must be set up", () => {
  it("using a value nobody set up", () =>
    expect(one("Text(score)")).toBe('error: Line 1: I can\'t find "score". Set it up first, like score is 0, or use it inside List(each score in …).'));
  it("changing a value nobody set up", () =>
    expect(one('Button("Go") → score is 1')).toBe('error: Line 1: I can\'t change "score" because it was never set up. Add score is 0 near the top.'));
  it("a value can be set up below where it's used", () => expect(all('Text(count)\ncount is 0')).toEqual([]));
  it("setting up the same value twice", () => expect(one("count is 0\ncount is 1")).toContain("count is set up twice (line 1 and line 2)"));
  it("each app is only known inside its List", () => {
    expect(all('apps is Data("https://x.com")\nList(each app in apps)\n  Text(app.name)')).toEqual([]);
    expect(one('apps is Data("https://x.com")\nList(each app in apps)\n  Text(app.name)\nText(app.name)')).toContain('Line 4: I can\'t find "app"');
  });
  it("private hides an Input's text, and only an Input's", () => {
    expect(all('Input(pin) {private}')).toEqual([]);
    expect(one('Text("x") {private}')).toBe("warning: Line 1: private hides what's typed in an Input, so it does nothing on Text.");
  });
  it("Input and Toggle set up their own value", () => expect(all('Input(name)\nTitle("Hi " name)\nToggle("Dark", dark)')).toEqual([]));
  it("screen names, labels, pictures and true/false aren't values", () =>
    expect(all('Screen(Home, fallback: Error)\nNav(bottom, Home → /, Saved apps → /saved)\non is true\nImage(placeholder.png, about: "x")')).toEqual([]));
  it("values in conditions and fallbacks are checked too", () =>
    expect(all('Badge("New") if isNew\nTitle(nam | "friend")')).toEqual([
      expect.stringContaining('Line 1: I can\'t find "isNew"'), expect.stringContaining('Line 2: I can\'t find "nam"')]));
});

describe("Validator: the word: settings", () => {
  it("a component that has no word: settings", () => expect(one('Title("Hi", size: 3)')).toBe('error: Line 1: Title doesn\'t take any word: settings, so "size:" does nothing.'));
  it("a near miss", () => expect(one('Input(name, hnt: "x")')).toBe('error: Line 1: Input doesn\'t have "hnt:". Did you mean hint:?'));
  it("animate: belongs in { }", () => expect(one('Card(animate: fade)')).toContain("Put it in { }, like Card{animate: fade}."));
  it("theme: only takes dark, light or auto", () => expect(one("theme: drak")).toBe("error: Line 1: theme: can be dark, light or auto. Did you mean dark?"));
  it("install: is auto or off", () => {
    expect(all("install: off")).toEqual([]);
    expect(one("install: of")).toBe("error: Line 1: install: can be auto (offer to install the app) or off. Did you mean off?");
  });
  it("a Button inside a top Nav is fine; in a bottom Nav, or anything else, Flash says where it goes", () => {
    expect(all('Screen(Home)\n  Title("Hi")\nNav(top, Home → /)\n  Button("Get started") → /')).toEqual([]);
    expect(one('Screen(Home)\n  Title("Hi")\nNav(bottom, Home → /)\n  Button("Get started") → /')).toContain("Nav(top, …)");
    expect(one('Screen(Home)\n  Title("Hi")\nNav(top, Home → /)\n  Text("Hi")')).toContain("only a Button");
  });
  it("motion: is calm or lively", () => {
    expect(all("motion: lively")).toEqual([]);
    expect(one("motion: wild")).toContain("motion: can be calm");
  });
  it("glow: is bright, soft or none", () => {
    expect(all("glow: soft")).toEqual([]);
    expect(one("glow: dim")).toContain("glow: can be bright");
  });
  it("headings: must be a font file too", () => {
    expect(all('headings: "fonts/Display.woff2"')).toEqual([]);
    expect(one('headings: "fonts/Display.png"')).toBe('error: Line 1: headings: needs a font file ending in .woff2, .woff, .ttf or .otf, like headings: "fonts/MyBrand.woff2".');
  });
  it("font: must be a font file", () => {
    expect(all('font: "fonts/Brand.woff2"')).toEqual([]);
    expect(one('font: "fonts/Brand.png"')).toBe('error: Line 1: font: needs a font file ending in .woff2, .woff, .ttf or .otf, like font: "fonts/MyBrand.woff2".');
  });
  it("name: needs quotes", () => expect(one("name: Pulse")).toContain('name: needs text in quotes'));
});

describe("Validator: Glide 3D", () => {
  it("a Model shows .glb or .gltf files", () =>
    expect(one('Model("shoe.png", about: "A shoe")')).toBe('error: Line 1: Model shows 3D files ending in .glb or .gltf, and "shoe.png" isn\'t one. Most 3D apps can save as .glb.'));
  it("a Model needs a file", () => expect(one('Model(about: "A shoe")')).toContain("Model needs a 3D file"));
  it("a Model without about: gets the same kind note as an Image", () =>
    expect(one('Model("shoe.glb")')).toBe('warning: Line 1: This Model has no description for people who can\'t see it. Add about: "…", like Model("models/shoe.glb", about: "A red running shoe").'));
  it("the file can come from a value", () => expect(all('shoe is "models/shoe.glb"\nModel(shoe, about: "A shoe") {spin, huge}')).toEqual([]));
  it("spin only turns a Model (or a Scene's Camera)", () => expect(one('Card {spin}')).toBe("warning: Line 1: spin turns a 3D Model (or a Scene's Camera), so it does nothing on Card."));
  it("a typo of spin", () => expect(one('Model("a.glb", about: "x") {spn}')).toContain("Did you mean spin?"));
});

describe("Validator: Scene, Light and Camera", () => {
  it("a Light outside a Scene", () => expect(one("Light(sun)")).toBe("error: Line 1: Light only works inside a Scene. Indent it under a Scene, next to its Models."));
  it("a misspelled light", () =>
    expect(one('Scene(about: "x")\n  Model("a.glb")\n  Light(sn)')).toBe("error: Line 3: Light can be sun or soft. Did you mean sun?"));
  it("a misspelled camera", () =>
    expect(one('Scene(about: "x")\n  Model("a.glb")\n  Camera(stil)')).toBe("error: Line 3: Camera can be orbit or still. Did you mean still?"));
  it("only 3D things go in a Scene", () =>
    expect(one('Scene(about: "x")\n  Model("a.glb")\n  Title("Hi")')).toBe("error: Line 3: A Scene holds Models, a Light and a Camera. Put Title above or below the Scene instead."));
  it("a Scene with nothing to see", () => expect(one('Scene(about: "x")\n  Light(sun)')).toContain("This Scene has no Model yet"));
  it("a second Light does nothing", () =>
    expect(one('Scene(about: "x")\n  Model("a.glb")\n  Light\n  Light(sun)')).toBe("warning: Line 4: A Scene uses one Light, so this second one does nothing."));
  it("the Scene's about: describes its Models too", () => expect(all('Scene(about: "Two gems")\n  Model("a.glb")\n  Model("b.glb")')).toEqual([]));
  it("without it, each Model needs its own, and the note says both ways", () =>
    expect(one('Scene\n  Model("a.glb")')).toContain('or describe the whole Scene, like Scene(about: "Earth and its Moon")'));
  it("Light takes a color; Camera takes spin", () =>
    expect(all('Scene(about: "x")\n  Model("a.glb")\n  Light(soft) {amber}\n  Camera(still) {spin}')).toEqual([]));
});

describe("Validator: friendly warnings", () => {
  it("an Image without a description", () =>
    expect(one("Image(placeholder.png)")).toBe('warning: Line 1: This Image has no description for people who can\'t see it. Add about: "…", like Image(app.cover, about: "The app\'s cover").'));
  it("an action Glide doesn't know yet", () => expect(one('Button("Save") → save')).toContain('I don\'t know the action "save" yet.'));
  it("a typo of back", () => expect(one('Button("Go") → bakc')).toBe('warning: Line 1: I don\'t know the action "bakc". Did you mean back?'));
  it("warnings still count as ok; errors don't", () => {
    expect(check("Image(placeholder.png)").ok).toBe(true);
    expect(check("Text(score)").ok).toBe(false);
  });
});

describe("Validator: knows where values come from (for hover)", () => {
  it("links each use back to where it was set up", () => {
    const r = check('count is 0\nText(count)\nButton("Add") → count is count + 1');
    expect(r.uses.map((u) => [u.name, u.decl.line])).toEqual([["count", 1], ["count", 1], ["count", 1]]);
  });
  it("a List item points at its each", () => {
    const r = check('apps is Data("https://x.com")\nList(each app in apps)\n  Text(app.name)');
    expect(r.uses.find((u) => u.name === "app")!.decl).toMatchObject({ how: "each", line: 2 });
  });
  it("parse mistakes come through check() as errors", () => {
    const r = check('Card(\n  Title("Hi")\n');
    expect(r.program).toBeNull();
    expect(r.problems[0]).toMatchObject({ level: "error", line: 1 });
  });
});

describe("Validator: points at the right word", () => {
  it("List(each … if …) can use the item in its condition, and Otherwise only goes inside such a List", () => {
    expect(all('apps is Data("data/apps.json")\nsearch is ""\nList(each app in apps if app.name has search)\n  Title(app.name)\n  Otherwise\n    Text("None")')).toEqual([]);
    expect(one('Card\n  Otherwise\n    Text("None")')).toBe("error: Line 2: Otherwise goes inside a List(each … in …), to show when the list has nothing in it.");
  });
  it("an unknown component underlines just its name, not everything inside it", () => {
    const p = check('Buton("Go") {teal}\n  → back').problems[0]!;
    expect([p.start, p.end]).toEqual([0, 5]);
  });
});

describe("Validator: if on a Screen", () => {
  it("is a mistake, since a Screen always shows", () =>
    expect(check('a is 1\nScreen(Home)\n  if a is 1\n    Text("Hi")').problems.map((p) => p.message)).toEqual([
      `Line 3: A Screen can't have an if, so its parts would show every time. Put the if at the end of the line it's for, like Text("Hi") if signedIn.`]));
});
