# 3D and motion in Glide: what's possible, and what it needs

Checked Dec 4 2026, during batch 3. Nothing here is built yet. It is a plan for you to approve.

---

## Part 1: 3D

**Verdict: yes, it's possible.** It should arrive as an add-on after Milestone 1, not in the core.
The core's promise is a tiny app (under 5 kb). A real 3D engine is about 150 kb, so it loads **only on screens that use 3D**. Every other screen stays tiny.

There are two levels, and the first one is almost free.

### Level 1: 3D-looking motion (0 kb extra, CSS only)

The browser can already tilt, flip and layer things in 3D. Glide only needs new style words:

```
Card {tilt}            -- leans toward your finger or mouse
Card {flip}            -- tap to turn it over; the indented lines below "back:" are its back side
Image(app.cover) {depth}   -- floats a little above the screen as you scroll
```

This can ship with **batch 5** (the real components).

### Level 2: real 3D scenes (WebGL)

You show a 3D model, or build a small scene, written as the same kind of tree:

```
Model("models/shoe.glb", about: "A red running shoe") {spin, large}

Scene
  Model("models/planet.glb", about: "Earth")
  Light(sun)
  Camera(orbit)        -- drag to turn the scene
```

Read it out loud: *"a model of a shoe that spins"*, *"a scene with a planet, sunlight, and a camera you can turn."* It passes the mantra test.

**What it needs:**

| Part | Work |
|---|---|
| Flash | New components `Model`, `Scene`, `Light`, `Camera`. The validator checks that the file is `.glb`/`.gltf`, and that `about:` is there (people who can't see it still get a description). |
| Runtime | A separate package, `@glide-dev/3d`, built on three.js. It loads only when a screen uses it, pauses when off-screen, follows the phone's "reduce motion" setting, and shows a still picture if the phone has no WebGL. |
| Gestures | Drag to turn, pinch to zoom, built in (no code). |
| Offline | The service worker caches the model files. |
| Sandbox | The phone preview shows the 3D scene live. |
| Tests | Flash's output is tested as usual. WebGL can't run in the test runner, so a browser check covers the drawing. |

**Risks:** download size (solved by loading lazily), battery on older phones (solved by pausing off-screen), and model files can be large (the validator warns above ~2 MB).

**Bonus:** on phones that support it, `Model` could offer "View in your room" (AR) for free.

**Suggested place in the plan:** after Milestone 1, as its own small milestone ("Glide 3D"), before or alongside Drop Store.

### Decided (Dec 4)
1. Names: `Model`, then `Scene`, `Light`, `Camera`.
2. When: right after Milestone 1, using three.js.

### Built in Glide 3D batch 1 (Dec 4)
`Model("file.glb", about: "…") {spin, large}`. Package `packages/3d` (three.js: GLTFLoader, OrbitControls, RoomEnvironment light), loaded with `import()` by the runtime's `Model`. Drag/pinch built in; pauses off-screen; draws nothing while still; reduced motion = no spin, no glide; no WebGL = the about: words. three.js is a separate `glide-3d` file, 149 kb gzipped. The demo gem is made by `packages/3d/scripts/make-gem.mjs`.

---

## Part 2: motion when you hover, tap and swipe

**What Glide has today:**
- Things can appear with motion: `{animate: fade}`, `slide-up` and `pop`.
- A Button gets a little brighter when the mouse is on it, and shrinks slightly when tapped. This is built into the look; you don't write it.
- That's all. There are no hover effects on Cards, no swipe or carousel, and no scroll animations yet.

**What's missing, and a suggested way to write each:**

| Motion | Suggested Glide | Built in? |
|---|---|---|
| A Card lifts when the mouse is on it | `Card {hover: lift}` | could be the default on Cards that have → |
| A Card presses in when tapped | `Card {tap: press}` | could be the default on anything with → |
| Swipe through slides (a carousel) | `List(each app in apps, swipe)` | new option on List |
| Things slide in as you scroll to them | `{animate: fade, on: scroll}` | new |
| Swipe a row away | `Card → remove[app] {swipe: left}` | later |
| Pull down to refresh | `List(each app in apps, refresh)` | later |

Everything follows the phone's "reduce motion" setting automatically.

**In the plan (decided Dec 4):** hover, tap, swipe-carousel, scroll-in and the Level 1 3D looks ship with **batch 5**, when the components become real. Swipe-to-remove and pull-to-refresh come later, with Drop Store. Still to settle: which motions are built in by default, and the exact words.

---

## Built in batch 5 (Dec 4)

| Motion | Glide |
|---|---|
| Press in when tapped | built in on anything with →; turn off with `{tap: none}` |
| Lift when the mouse is on it | built in on a Card with →; or `{hover: lift}`; `{hover: glow}`; `{hover: none}` |
| Slides you swipe through | `List(each app in apps, swipe)` |
| Play an animation when scrolled to | `{animate: fade, on: scroll}` |
| Lean toward the finger | `{tilt}` |
| Turn over when tapped | `Card {flip}` holding two Cards: the front, then the back. Typing in a box or flicking a switch on it doesn't turn it over; a Button with → does its own thing |
| Float and drift while scrolling | `{depth}` |

All of it stops moving when the device asks for reduced motion. The flip uses two inner Cards instead of a `back:` line, so the parser needed no new rule.

### Built in Glide 3D batch 2 (Dec 4)
```
Scene(about: "Earth and its Moon") {large}
  Model("models/planet.glb") {spin}
  Model("models/moon.glb") {small}
  Light(sun) {amber}
  Camera(orbit)
```
Models stand side by side in the order written, each scaled to the same size first, then by its size word (small ½, large 1½, huge 2, giant 3). `{spin}` on a Model turns it in place; on the Camera it circles the Scene. `Light`: `sun` or `soft` (the default), with an optional color. `Camera`: `orbit` (the default) or `still` (the page scrolls past it). The Scene's `about:` describes everything in it; without one, the Models' own are joined. Only Models, a Light and a Camera go in a Scene. Sample models (gem, planet, moon) come from `packages/3d/scripts/make-models.mjs`.

Not yet: placing models anywhere other than side by side (`at:`), shadows, model animations.

## Parked: coming back to these (Dec 4)
We left Glide 3D here to start Drop Store. Come back for:
- **3D-3 "View in your room" (AR):** a Model can be placed on the floor through the phone's camera.
- **More 3D:** placing models with `at:`, shadows, a model's own animations.
