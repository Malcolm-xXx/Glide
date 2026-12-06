// The Glide code behind each tile in Sandbox's Components page.
// Flash's tests check every one compiles with no problems, so the gallery never shows broken code.

export interface Tile { name: string; code: string; tall?: boolean }

export const components: Tile[] = [
  { name: "Screen", code: `Screen(Home)\n  Title("A whole page")\n  Text("Everything indented under a Screen is one page of your app.") {gray}` },
  { name: "Nav", tall: true, code: `Screen(Home)\n  Title("Home")\nScreen(Search)\n  Title("Search")\nScreen(Saved)\n  Title("Saved")\n\nNav\n  Home → /\n  Search → /search\n  Saved → /saved` },
  { name: "Card", code: `Card\n  Title("Tidy")\n  Text("A calm home in ten minutes a day") {gray}` },
  { name: "Title", code: `Title("Large") {large}\nTitle("Huge") {huge}` },
  { name: "Text", code: `Text("Plain words, shown as written.")\nText("Gray for quieter notes.") {gray}` },
  { name: "Button", code: `count is 0\n\nButton("Tapped " count " times") → count is count + 1\nButton("Start again") {ghost} → count is 0` },
  { name: "Image", code: `app is Data("https://example.com/featured")\n\nImage(app.cover, about: "Cover of " app.name)` },
  { name: "Badge", code: `Badge("New")\nBadge("Sale") {coral}\nBadge("Beta") {purple}` },
  { name: "Input", code: `name is ""\n\nInput(name, hint: "Type your name")\nTitle("Hello, " name | "friend")` },
  { name: "List", code: `List\n  Account → /account\n  Alerts → /alerts\n  Saved apps → /saved` },
  { name: "Toggle", code: `Toggle("Dark mode", darkMode)\nText("On") {teal}\n  if darkMode` },
  { name: "Divider", code: `Text("Above the line")\nDivider\nText("Below the line")` },
  { name: "Loader", code: `Loader("Loading your apps…")` },
  { name: "Toast", tall: true, code: `Button("Save") → Toast("Saved!")` },
  { name: "Sheet", tall: true, code: `Button("Open a Sheet") → Sheet\n  Title("A drawer")\n  Text("Tap outside it to close.") {gray}` },
];

/** Components that came after the first 15, while building Drop. */
export const more: Tile[] = [
  { name: "Meter", code: `left is 14\n\nMeter(left, of: 20) {green}\nMeter(5, of: 20) {amber}\nMeter(1, of: 20) {red}\nButton("Spend 2") {ghost} → left is left - 2` },
  { name: "Stars", code: `Stars(4.7)\nStars(myStars, pick) → Toast("Thanks for rating")` },
  { name: "Steps", code: `Steps(2, "Sign in", "Your app", Check)` },
  { name: "Choice", code: `kind is "Games"\n\nChoice(kind, Games, Tools, Health)\nText("Showing " kind) {gray}` },
];

export const motions: Tile[] = [
  { name: "Lift (built in)", code: `Card → Toast("Tapped")\n  Title("Point at me")\n  Text("A Card with → lifts and presses by itself.") {gray}` },
  { name: "hover: glow", code: `Card {hover: glow}\n  Title("Glow")\n  Text("A soft accent glow under the mouse.") {gray}` },
  { name: "tilt", code: `Card {tilt}\n  Title("Tilt me")\n  Text("Leans toward your mouse or finger.") {gray}` },
  { name: "flip", code: `Card {flip}\n  Card\n    Title("Tap me")\n    Text("This is the front.") {gray}\n  Card\n    Title("The back")\n    Text("Tap again to turn back.") {gray}` },
  { name: "swipe", tall: true, code: `apps is Data("https://example.com/apps")\n\nList(each app in apps, swipe)\n  Card\n    Image(app.cover, about: "Cover of " app.name)\n    Title(app.name)` },
  { name: "on: scroll", tall: true, code: `Text("Scroll down inside this box.") {gray}\nDivider\nText("…") {gray}\nText("…") {gray}\nText("…") {gray}\nText("…") {gray}\nCard {animate: slide-up, on: scroll}\n  Title("Hello down here")\n  Text("I slid in when you reached me.") {gray}` },
  { name: "depth", tall: true, code: `Text("Scroll inside this box.") {gray}\nCard {depth}\n  Title("Floating")\n  Text("Drifts above the page as you scroll.") {gray}\nText("…") {gray}\nText("…") {gray}\nText("…") {gray}` },
];

export const threeD: Tile[] = [
  { name: "Model {spin}", tall: true, code: `Model("models/gem.glb", about: "The Glide gem") {spin, large}` },
  { name: "Scene", tall: true, code: `Scene(about: "A planet and its moon")\n  Model("models/planet.glb") {spin}\n  Model("models/moon.glb") {small}\n  Light(sun)` },
  { name: "Light {amber}, Camera {spin}", tall: true, code: `Scene(about: "Three gems in warm light")\n  Model("models/gem.glb") {small}\n  Model("models/gem.glb")\n  Model("models/gem.glb") {small}\n  Light(soft) {amber}\n  Camera(still) {spin}` },
  { name: "Model in a Card", tall: true, code: `Card\n  Model("models/gem.glb", about: "The Glide gem")\n  Title("Drag me")\n  Text("Turn it with a finger. Pinch to zoom.") {gray}` },
];
