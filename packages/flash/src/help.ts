// What each word and symbol means, in plain English. Sandbox shows these when you hover.

import type { Token } from "./lexer";
import { SIZES, COLORS, ANIMATIONS } from "./validator";

const SIZE_PX: Record<string, number> = { small: 12, normal: 16, large: 24, huge: 32, giant: 48 };

export const SYMBOL_HELP: Record<string, string> = {
  "(": "contains: what this component holds, like Title(\"Hi\")",
  ")": "the end of what the component contains",
  "{": "looks like: how it looks, like {large, bold}",
  "}": "the end of how it looks",
  "[": "with this value: take something along, like /detail[app]",
  "]": "the end of the value taken along",
  "→": "goes to / does: what happens when you tap it",
  ",": "and also: separates things in a list",
  "|": "or, if missing, use: the value on the right is used when the left one is empty",
  ":": "which is: the word before it says what the value means",
  "#": "a color, like #00C9A7",
  "+": "plus", "-": "minus", "*": "times", "/": "a screen's address, like /apps (or divided by, between numbers)",
};

export const KEYWORD_HELP: Record<string, string> = {
  if: "only when: show this only when the condition is true",
  not: "is not: flips the condition",
  and: "and: both must be true",
  or: "or: at least one must be true",
  is: "is: sets up a value (count is 0), changes it after →, or checks it after if",
};

export const COMPONENT_HELP: Record<string, string> = {
  Screen: "a whole page of your app. Its name goes first: Screen(Home). Screen(Lists, in: Learn) keeps Learn lit in the Nav while it is open",
  Nav: "the bar for moving between screens: Nav(bottom, Home → /, Apps → /apps)",
  Card: "a box that groups things. Put what's inside on the indented lines below it",
  Title: "big heading text",
  Text: "normal text",
  Button: "something to tap. Say what happens with →",
  Image: "a picture. Add about: \"…\" to describe it for people who can't see it, and light: \"…\" for another picture when the app looks light",
  Every: "does something again and again while it is on the screen: Every(\"1 second\") → left is left - 1",
  Find: "the first one in a list that fits: chosen is Find(each note in notes if note.id is openNote)",
  Swipe: "a finger across the screen, or an arrow key: Swipe(left) → lane is lane - 1",
  Random: "picks for you: dice is Random(1, 6), or Random(\"Heads\", \"Tails\"), or Random(words)",
  Upload: "a button to pick a picture and send it to your Supabase Storage. Upload(logo, to: \"pictures\") keeps its web address in logo. Add many for several pictures (a list), or video for a video",
  Change: "Change(\"table\", row.id, column: value) changes one row, the one with that id: → Change(\"notes\", note.id, done: true)",
  Delete: "Delete(\"table\", row.id) deletes one row, the one with that id: → Delete(\"notes\", note.id)",
  Save: "Save(\"table\", …) adds a row, or changes it if it's already there (the same key, like your own profile): → Save(\"profiles\", name: name)",
  Ask: "Ask(\"name\", …) asks one of your Supabase functions and waits for its answer, then reads your tables again: → site is Ask(\"read-manifest\", link: link)",
  Video: "a short video. It plays by itself, without sound, while it's on screen. Add about: \"…\" to describe it",
  Model: "a 3D model (.glb or .gltf) you can turn with a finger and pinch to zoom. Add about: \"…\" to describe it",
  Badge: "a small label, like \"New\"",
  Link: "words you tap to go somewhere: a web address opens in a new tab, a screen opens here. Link(\"GitHub\", to: \"https://github.com/you\") or Link(\"Learn\", to: \"/first\"). An empty address hides it. Words like Instagram, GitHub or X show that network's logo. Indent parts under Link(to: …) to make one tappable badge",
  Input: "a box to type in. It changes its value as you type: Input(name, hint: \"Your name\")",
  List: "a list. List(each app in apps) repeats the lines below for every app; add if to keep only some: List(each app in apps if app.name has search)",
  Otherwise: "inside a List(each …): what shows when the list has nothing in it, like no apps matching a search",
  Toggle: "an on/off switch. It changes its value by itself: Toggle(\"Dark mode\", darkMode)",
  Stars: "a rating out of 5, painted in stars: Stars(app.rating). Add pick to let people tap one: Stars(myStars, pick) → Save(\"ratings\", stars: myStars)",
  Slides: "slides that fade from one to the next by themselves: Slides(every: 5) with a Card for each slide indented under it. Dots underneath jump to any slide; it waits while the mouse or keyboard is on it. Add at: page to keep the slide number in a value, so Steps(page, …) can follow along",
  Meter: "a bar filled by how much there is, out of a whole: Meter(balance, of: 50) {green}. Without of:, it's out of 100",
  Steps: "a bar of steps, with the one you're on lit: Steps(2, \"Sign in\", \"Your app\", Check)",
  Choice: "pills to pick one from. It changes its value by itself: Choice(kind, Games, Tools)",
  Divider: "a thin line between things",
  Loader: "a spinner that shows something is loading",
  Toast: "a short pop-up message, usually after →",
  Part: "makes your own part: Part(Weather, city) with the lines it's made of indented under it. Then Weather(\"Lagos\") works like any other part",
  Action: "an action from a plugin's JavaScript: Action(Confetti, from: \"plugins/confetti/confetti.js\"), then Button(\"Yay\") → Confetti",
  Notify: "a notification on the phone, after →: Notify(\"Water\", \"Time for a glass\"). The first time, the phone asks if it's allowed; if not, it shows as a Toast. Later: Notify(\"Water\", \"Time for a glass\", in: \"30 minutes\") or at: \"9:00\"",
  Sheet: "a drawer that slides up from the bottom. Put what's inside on the indented lines below it. → Sheet {popup} opens it in the middle of the screen instead",
  Data: "loads data from the internet: apps is Data(\"https://…\")",
};

export const WORD_HELP: Record<string, string> = {
  ...Object.fromEntries(SIZES.map((s) => [s, `a text size: ${SIZE_PX[s]}${s === "huge" ? " (a Title grows to 40 on a wide window)" : ""}`])),
  ...Object.fromEntries(COLORS.map((c) => [c, `the color ${c}`])),
  ...Object.fromEntries(ANIMATIONS.map((a) => [a, `an animation: it appears with a ${a} motion`])),
  bold: "thick text",
  ghost: "an outline-only Button",
  private: "an Input that shows dots instead of what's typed, like a PIN or a key",
  animate: "how it moves when it appears: fade, slide-up or pop",
  color: "your app's own color, for its buttons and highlights: color: blue, or a hex like color: #7C5CFF",
  number: "an Input that brings up the number keys and takes only a number",
  tall: "an Input with room for many lines, for notes and messages. It grows as you write",
  ring: "makes a Meter a round dial. What you indent under it sits in the middle",
  money: "a number written as money: 1250 shows as 1,250.00",
  clock: "a number of seconds written like a clock: 90 shows as 1:30",
  remember: "keeps a value on this phone, so it is still there next time: remember count is 0. End it with each day to start again every morning",
  empty: "a list with nothing in it yet: remember notes is empty",
  installed: "the apps Get has added, remembered on this phone",
  unfinished: "the apps that were added but aren't on the home screen yet, like Button(\"Finish installing\") → guide[app] if unfinished has app",
  guide: "guide[app] shows the steps to put an app on the home screen again",
  today: "today's date, like Wednesday, December 23, 2026. yesterday is the day before",
  yesterday: "yesterday's date, written like today",
  more: "is more than: checks a number, like if left is more than 0",
  less: "is less than: checks a number, like if left is less than 10",
  board: "on a Card: its parts become equal squares, this many across, like Card {board: 3} for a three-by-three game",
  hover: "hover: what happens when the mouse is on it: lift, glow or none",
  tap: "tap: what happens when you press it: press (shrinks a little) or none",
  on: "on: scroll plays the animation when it scrolls into view",
  scroll: "on: scroll plays the animation when it scrolls into view",
  lift: "rises a little, with a deeper shadow", glow: "hover: glow gets a soft accent glow. In app.glide, glow: bright (teal and purple glows behind every page, the usual), soft (one faint teal glow at the top, and quieter glass Cards without a drop shadow) or none", press: "shrinks a little while pressed", none: "turns the built-in motion off",
  tilt: "leans toward your finger or mouse, in 3D",
  code: "on a Card: its Texts become numbered, colored lines of Glide, one Text per line. On an Input: a box to type Glide in, for Run(…). It colors the code and marks a mistake in red",
  Run: "runs the Glide in a value as a little app, and says what's wrong in plain English: Input(myApp) {code}, then Run(myApp), in a Card {phone}. Run(myApp, worked: goodApp) keeps the last code that worked in goodApp",
  drop: "one sharp top-right corner, like the tip of a drop, on a Card, Button, Input, Badge or Sheet. A Button with it also gets a small drop before its words",
  outline: "on a Title: the letters are drawn as outlines in the accent color, like big chart numbers",
  receipt: "on a Card: a dashed receipt, with a dotted line under each row inside it",
  copy: "on a Card or a Title: a copy icon. Tap it, and the words are ready to paste",
  sign: "on a Badge: a cardboard sign, tilted a little, like one held up; beside a {whole} picture they stand together, centered",
  popup: "on a Sheet: it opens in the middle of the screen as a popup, instead of sliding up from the bottom",
  orb: "on a Card: a soft glowing ball of the Card's color in its top corner. Color it like any Card: Card {purple, orb}",
  stay: "on a Button in a Sheet: tapping it does its thing and the Sheet stays open, for a step before the last, like \"Email me a code\"",
  backdrop: "on an Image in a Card {story}: the picture fills the card like a poster behind the words (it drifts slowly with motion: lively)",
  live: "on a Text: a small glowing dot in the accent color before the words, for a line about right now, like today's date",
  initials: "on a Badge of a name: a round badge with its first letters (\"TA\" for Tola Ade), each person in their own color, for beside a comment",
  wide: "shows a part only on a wide window (900px and up); a phone leaves it out, for extras a phone has no room for",
  story: "on a Card: a tall story card that glows in the colors of its app icon (with motion: lively the light drifts like a moving picture), its first icon floating up there, a big headline, and its last row (a Card {row, clear}) at the bottom",
  side: "on a Card: its first part is a narrow menu that stays in view beside the rest when the screen is wide, and sits on top on a phone",
  columns: "on a Card: its parts sit in two columns when the screen is wide, one under the other on a phone",
  phone: "on a Card: it looks like a phone, to show an app inside a page",
  spin: "turns a Model slowly, all by itself. On a Scene's Camera, it circles the whole Scene",
  Scene: "a 3D scene: indent Models under it (they stand side by side), plus a Light and a Camera if you like",
  Light: "lights a Scene: sun (one bright light from above) or soft (light from every side). Add a color, like {amber}",
  Camera: "how you look at a Scene: orbit (drag to turn, pinch to zoom) or still. {spin} circles the Scene by itself",
  sun: "Light(sun): one bright light from above",
  soft: "Light(soft): gentle light from every side",
  orbit: "Camera(orbit): drag to turn, pinch to zoom",
  still: "Camera(still): it stays where it is",
  flip: "tap to turn the Card over: the first Card inside is the front, the second the back (a row on the front is centred, with 42px initials)",
  depth: "floats above the screen and drifts as you scroll",
  swipe: "swipe: show the list as slides you swipe through",
  back: "go back to the screen before",
  each: "each … in …: repeat for every item",
  in: "each … in …: the list to repeat over",
  then: "then: do this next, after the action before it worked",
  catch: "catch: do this if the action before it failed",
  hint: "hint: the gray text in an empty Input",
  fallback: "fallback: what to show if this screen fails",
  about: "about: describes an Image, Video or Model for people who can't see it. In app.glide, about: is one or two lines about your app, shown when people install it",
  lazy: "lazy: load the picture only when it scrolls into view",
  bottom: "put the Nav at the bottom", top: "put the Nav at the top",
  true: "yes", false: "no",
  name: "name: your app's name", theme: "theme: dark, light or auto", font: "font: your own font file", headings: "headings: a font file just for titles and big numbers, like headings: \"fonts/Display.woff2\"; everything else keeps font:", icon: "icon: your app's logo, a square .png (512 by 512), used on the home screen and in Drop",
  install: "install: auto offers to put your app on the home screen; off never asks. install[app] (Get in a store) keeps the app in My Apps and installs it right there where the browser can (Web Install API); elsewhere it opens its site with ?install and shows the steps",
  motion: "motion: calm (things move only when touched, the usual) or lively (glows drift, story icons float, cards glide in as you scroll, a light sweeps across cards and buttons under the mouse). Phones set to reduce motion stay still either way",
  layout: "layout: app (a phone app, the usual), narrow (stays about as wide as a phone on a big window) or site (a website: a bar across the top with the app's name, wider pages, bigger headlines)",
};

/** A plain-English explanation of one token, if Glide has one. */
export function explainToken(t: Token): string | undefined {
  switch (t.type) {
    case "symbol": case "op": return SYMBOL_HELP[t.value];
    case "keyword": return KEYWORD_HELP[t.value];
    case "component": return COMPONENT_HELP[t.value];
    case "word": return WORD_HELP[t.value];
    case "number": return t.unit ? undefined : "a number (as a size, it's that many points)";
    case "hex": return "a color, written as a hex code";
    case "string": return "text, shown exactly as written";
  }
}
