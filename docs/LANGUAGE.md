# ◈ The Glide language: spec v0

> If you can describe it, you can build it.

This is the rulebook Flash (the Glide compiler) follows. Every rule must pass the mantra test: **read it out loud and it makes a sentence.**

Status: **v0, approved Dec 4 2026.** Updated Dec 4 2026: code is laid out as a tree (section 3); Flash's checks (section 9).

---

## 1. Files

```
my-app/
  app.glide          ← the app's name, theme, font, Nav, and shared values
  screens/
    Home.glide       ← one Screen per file
    Detail.glide
  parts/             ← optional: your own parts, Part(Weather, city) (section 9)
  plugins/           ← optional: plugins added with glide add confetti (section 9)
  AGENTS.md          ← a guide AI coding tools read, so they can write Glide (glide ai adds it to an older app)
  public/
    fonts/           ← optional: your own font files
    images/          ← optional: your pictures and your logo
    screenshots/     ← optional: pictures of your app, shown before people install it
```

`app.glide` example:

```
name: "Pulse Notes"
about: "Notes that save before you blink."  -- optional; one or two lines, shown when people install it
icon: "images/logo.png"             -- optional; a square .png, 512 by 512. Leave out to use ◈
theme: auto                         -- dark, light or auto (follows the phone, its status bar too). By day, colored words turn a little darker so they stay easy to read
font: "fonts/MyBrand.woff2"         -- optional; leave out to use the phone's own font
headings: "fonts/Display.woff2"     -- optional; a font just for titles and big numbers (everything else keeps font:)
welcome: Welcome                    -- optional; Screen(Welcome) opens the first time only, without the Nav
color: blue                         -- optional; your app's own color, for its buttons and highlights: a color name or a hex like #7C5CFF. Leave out for teal
motion: lively                      -- optional; calm (the usual: things move only when touched) or lively (glows drift, story icons float, cards glide in as you scroll)
glow: soft                          -- optional; bright (the usual: teal and purple glows behind every page), soft (one faint teal glow at the top, and quieter glass Cards without a drop shadow) or none
layout: narrow                      -- optional; a small app: on a big window it stays about as wide as a phone, in the middle
layout: site                        -- or a website: a bar across the top with the app's name, wider pages, bigger headlines

Nav(bottom, Home → /, Apps → /apps, Saved → /saved, Profile → /profile)

signedIn is false
```

With `layout: site`, the bar shows the app's icon and name (just the icon on a narrow phone) and each Nav word as plain text. A picture placed straight on a Screen is a wide banner that fades into the page at its foot; a picture at the top of a Card is a 3 by 2 photo. What's in view when a page opens shows at once, and each part below glides up into place as it scrolls into view, Cards in a row one after another, and glass Cards glow softly at their edge under the mouse. Nothing to write; a phone set to reduce motion skips it.

**A button in the top bar.** Put a Button on the line below a top Nav and it sits at the end of the bar on every page, like a "Get started" button:

```
Nav(top, Start → /, Learn → /learn)
  Button("Get started") → /learn
```

Only a Button goes there, and only in a top Nav; the bottom bar has room for links only.

**Which Nav word is lit.** The Nav lights up the word for the screen you're on. A screen that isn't in the Nav can say which word it belongs under: `Screen(Lists, in: Learn)` keeps Learn lit while Lists is open, like a lesson inside Learn or a detail page inside Apps.

**Helping people find it on Google.** Once your app has its own address, put it in `app.glide`: `address: "https://example.com"`. `glide build` then makes a page for each screen that search engines and link previews can read before the app starts, a list of them all (`sitemap.xml`, and `robots.txt` pointing to it), and a "not found" page for addresses that don't exist. If the same app is on more than one address, this is the one search engines are told to use. Give a screen its own title and line for the search results: `Screen(Learn, title: "Learn to cook", about: "Ten short lessons for your first meal.")`. The title is also what the browser's tab says. Both are plain words in quotes. Without them, a screen uses its name and the app's `about:`. A screen that needs a value, like `Screen(App[app])`, gets no page of its own. Nothing here can promise a place in the results.

**Asking people to install.** Every finished app asks once, politely, to go on the home screen. If yours is a website and not an app, write `install: off` in `app.glide` and nobody is asked. It still works offline, and people can still install it from their browser's menu.

**When you put a new version online.** You don't have to do anything. For a few seconds a web host can hand out the wrong file while it switches to your new version. A finished app notices, asks again and opens by itself, and it never keeps a wrong file for offline.

**What people see before they install.** `glide build` puts your app's name, `about:` and `icon:` into the app's install file (its manifest), and adds every picture in `public/screenshots/` in name order (a tall picture counts as a phone screenshot, a wide one as a computer screenshot). Phones and stores like Drop read them from there. Flash says so if the logo is missing, not square, or smaller than 512 by 512.

---

## 2. The 12 symbols

| Symbol | Say it as | Example |
|---|---|---|
| `( )` | contains | `Title("Hi")` (a title that contains the words Hi) |
| `{ }` | looks like | `Title("Hi"){large, bold}` |
| `[ ]` | with this value | `→ /detail[app]` (go to detail with this app) |
| `→` | goes to / does | `Button("Go") → /apps` |
| `,` | and also | `Title("A"), Text("B")` |
| `\|` | or, if missing | `Image(app.cover \| placeholder.png)` |
| `#` | color | `{#00C9A7}` |
| `:` | which is | `fallback: Error` (the word before `:` carries the meaning) |
| `if` | only when | `Badge("New") if app.isNew` |
| `not` | is not | `if not app.installed` |
| `and` | and | `if signedIn and app.free` |
| `or` | or | `if app.free or app.owned` |

---

## 3. Components, laid out as a tree

A component is a capitalized word. Its own values go in `( )`, and everything **inside** it goes on the lines below, indented:

```
Name(its values) {how it looks} → what it does  if when
  what goes inside
  what goes inside
```

Only the name is required. `Card` and `Divider()` both work.

**Indenting is how you say "inside".** Lines that line up are side by side; a line indented further goes inside the line above. Read it like an outline:

```
Screen(Home)
  Title("Today") {huge}
  Card {animate: slide-up}
    Image(app.cover | placeholder.png)
    Title(app.name) {bold, large}
    Button("Install") {teal}
      → install[app]
      if not app.installed
```

*A Home screen, with a huge title and a card that slides up. Inside the card: an image, the app's name, and a teal Install button that installs the app, only if it isn't installed.*

- Use spaces or tabs, but not both in one file. Two spaces is the usual step.
- An `if` goes at the end of the line it's for. On a line of its own with more lines under it, or on a Screen, it's a mistake, and Flash says so. To show several things together, put them in a `Card {clear}` and write the `if` after it.
- A long line can continue below: lines that start with `→`, `if` or `then:` belong to the line above.
- `Button("More") → Sheet` gives the indented lines below it to the Sheet.
- Short things can still sit on one line with `( )` and commas: `Card( Title("Hi"), Text("there") )`. Inside `( )`, spacing doesn't matter.
- If the spacing doesn't line up, Flash says so: *Line 9: This line's spacing doesn't line up with the lines above. Use 4 spaces to put it inside Card (line 5), or 2 spaces to put it next to Card.*

The 15 components: **Screen · Nav · Card · Title · Text · Button · Image · Badge · Input · List · Toggle · Divider · Loader · Toast · Sheet**

Trailing commas are fine.

---

## 4. How things look: `{ }`

**When a word needs a colon.** A word that means nothing until it has an answer takes one: `size: 30`, `space: 20`, `move: left 20`. A word that already works by itself doesn't; a number after it says how much: `teal 70%`, `bold 40%`.

The layout follows the width of the window, not the kind of device. On a wide window (900px and up) an app's bottom Nav becomes an opening dock: the phone's floating bar stood up on the left, a slim column of icons that slides open to show the names while you point at it (the arrow at its foot folds it into one menu icon at the top, and the app remembers), screens keep a comfortable width, slides show two at a time, a `huge` Title (a page's name) grows from 32 to 40, `tiles` show four across, and Buttons in Cards are sized to their words. Narrow the window and it becomes the phone layout again, where the bottom bar names each icon under it. Nothing to write: it's automatic.

The address bar follows the screens: `/today` opens Today, refresh keeps you where you were (with the app you tapped), and the browser's Back button is the same as `→ back`. A screen that needs a value, like `Screen(App[app])`, opens the first screen when reached from a bare link.


| Write | Means |
|---|---|
| `small` `normal` `large` `huge` `giant` | text size 12 · 16 · 24 · 32 · 48 |
| `size: 30` | an exact size (never write `px`; Flash will tell you). On an Image it is how wide the picture is. `{30}` alone still means the same, but `size:` says what the number is for |
| `size: 150%` | a size next to normal words: 100% is 16, 200% is twice as big. On an Image, how much of the width it fills |
| `teal 70%`, `#00C9A7 70%` | a softer color, from 1% to 100%. Works with every color, on words, Buttons, Badges, Meters and Cards |
| `bold 40%` | a little thicker than normal; 100% is the same as `bold`. Some phones only have a few thicknesses, so close numbers can look the same there |
| `left` `center` `right` | where a part stands: words, a Button, a Badge, a picture. On a Card, everything inside it stands there: `Card {center}` |
| `top left` `top right` `bottom left` `bottom right` | pins a part to that corner: words, a Button, a Badge, a picture. Inside a Card, a corner of that Card, like `Badge("New") {top right}` over a picture. Straight on a Screen, a corner of the screen, and it stays there while the page scrolls, like a + button. Nothing makes room for it, so keep it small. `space: 20` moves it further from the edge |
| `space: 20` | empty room around a part, on every side |
| `move: left 20` | nudges a part from where it stands: `left`, `right`, `up` or `down`. Its neighbors don't move, so it can cover them or leave a small screen: use `left`, `center` or `right` first |
| a color name: `teal amber red blue purple coral green pink gray white black` | text color (button color for Button, tinted glass for Card) |
| a hex: `#00C9A7` | the same, exact color |
| `bold` | thick text |
| `ghost` | outline-only button |
| `private` on an Input | shows dots, not what's typed, and the phone doesn't remember it: `Input(pin, hint: "Your PIN") {private}` |
| `icon` | an Image becomes a rounded app icon; size words make it bigger |
| `row` | a Card's parts sit side by side; Titles and Texts next to each other stack in the middle, with Stars after them and any Badge between them (parts with `if` too). Badges after the last of them sit to the side. Cards inside a `row` Card sit side by side, all the same width (one left alone on the last line too), and stack on a phone. Beside an Image, a `Card {clear}` with a Title takes the room left, so an icon can have its name, words and a Button stacked next to it |
| `code` | a Card shows its Texts as numbered, colored lines of Glide, for docs and tutorials: one `Text` per line, `Text("")` for a blank line, `\"` for a quote inside |
| `phone` | a Card looks like a phone with an app inside: put the parts of the app in it to show what the code makes. With just an `Image` inside, the picture is the phone's screen, like a screenshot. Inside a colored Card (`Card {purple}`), the phone stands in the middle of a colored panel, to show off an app, with the words beside it lined up to its middle. A colored Card holding just a `{whole}` Image (a logo or a character) shows it floating in the middle of the panel, with the words beside it lined up to its middle. A `{whole}` picture has no box behind it, so a see-through picture stays see-through, and a size word scales it: `Image("ray.webp") {whole, small}` |
| `copy` on a Card or a Title | a copy icon: tap it and the words are ready to paste somewhere else, like a command or a promo code. It sits in a Card's corner, `Card {code, copy}`, or right after a Title's words, `Title("Listen") {copy}` |
| `code` on an Input | a box to type Glide in: Tab adds two spaces, and Enter keeps your place, two spaces further in under a Screen, Card, List or Sheet |
| `sticky` | stays in view at the bottom while you scroll (an Install button) |
| `ring` on a Meter | a round dial. What you indent under it sits in the middle: `Meter(left, of: 60) {ring}` with a `Title(left)` below it |
| `number` on an Input | brings up the number keys and takes only a number: `Input(bill, hint: "0.00") {number}` |
| `tall` on an Input | room for many lines, for notes and messages; it grows as you write: `Input(note, hint: "Start writing") {tall}` |
| `money` | writes a number as money: `Title(share) {money}` shows 1250 as 1,250.00. Words beside it stay as they are: `Text("Each pays ₦" share) {money}`. For a Title, Text or Badge |
| `clock` | writes a number of seconds like a clock: `Title(left) {clock}` shows 90 as 1:30 and 1500 as 25:00. For a Title, Text or Badge |
| `board: 3` | a Card becomes a board: every part in it is an equal square, 3 across (2 to 20), on a phone and on a wide window. A picture fills its square. A List in it gives one square per row. For games and keypads: `Card {board: 3}` holding nine Cards. Add `down: 14` for a board that isn't as tall as it is wide, and see "Things that move" for putting pictures on it. The rest of the page lines up with the board |
| `clear` | a Card without its glass box: the parts alone, for a screen's header |
| `round` | an Image becomes a circle with a thin ring, like a profile photo |
| `tiles` | a Choice becomes a grid of tiles instead of a row of pills |
| `whole` | an Image shows the whole picture, uncropped, like a phone screenshot |
| `drop` | one sharp top-right corner, like the tip of a drop, on a Card, Button, Input, Badge or Sheet. A Button with it also gets a small drop before its words: `Button("Get") {small, ghost, drop}`. Use it on your own parts, not on app icons, so icons keep their own shape |
| `outline` on a Title | the letters are drawn as outlines in the accent color, for chart numbers: `Title(app.topRank) {outline}` |
| `receipt` on a Card | a dashed receipt in 13px words with a dotted line under each row inside it; a `Card {row}` inside is one line, its words on the left and the last part on the right (a List there lines up on the right too) |
| `sign` on a Badge | a cardboard sign in dark 13px bold words, tilted a little as if held up. In a Card with a `{whole}` picture under it, the two stand together in the middle, the picture 220px wide: someone holding the sign. |
| `outline` on a Title (rank) | in a `Card {row}` it makes a snug chart row: less padding and a 46 icon. Tiles in a `List(…, tiles)` have a 60 icon, the name right on its words and Get just under. A row of a Title and a Link (`New this week` · `See all`) is a section head: more room above, close to what it heads. Teal words (`Text(…) {teal}`) are a lighter teal on a dark theme so small text reads |
| `live` on a Text | a small glowing dot in the accent color before the words, for a line about right now: `Text(today.date) {small, live}` |
| `popup` on a Sheet | `→ Sheet {popup}` opens in the middle of the screen as a popup instead of sliding up from the bottom (add `drop` for the drop corner). Inside it, the Title is a small heading, a List of places sits on one grouped glass panel (a Toggle right after it joins the panel), Buttons side by side are tinted tiles, and a small Button last, like `Button("Done") {small}`, sits on the right and closes it |
| `orb` on a Card | a soft glowing ball of the Card's color in its top corner, behind the parts: `Card {purple, orb}` for an app's header. A row of Badges in it are glass pills 6px apart; a `{gray}` one is plain glass |
| `story` on a Card | a tall story card: a glow in the colors of its first icon (it drifts like a moving picture with `motion: lively`), that icon floating up in the corner, a big headline, and its last row (a `Card {row, clear}` with the app and Get) at the bottom. Color it like any Card, `Card {teal, story}`, for a story without an icon |
| `columns` on a Card | its parts sit in two columns when the window is wide (900px and up), one under the other on a phone: an app's details on the left and what people say on the right (in an app the left one is a little wider, 1.4 to 1). When the first part is a `story` Card, it takes two thirds of the width. A page with columns beside the side menu is up to 1024px wide; other pages keep to 820px so lines stay easy to read |
| `side` on a Card | its first part is a narrow menu that stays in view beside the rest when the window is wide (900px and up), like a docs page. On a phone a slim bar says Menu and names the page you're on; tap it and the menu slides in from the side: `Card {side}` holding a `Card` of links, then the page. Start the menu with a word, like `Text("Show")`, when it's a short list to pick from: on a phone the bar says that word and what's picked, and the list opens right under it |
| `stay` on a Button in a Sheet | tapping it does its thing and the Sheet stays open, for a step before the last: `Button("Email me a code") {stay}` |
| `backdrop` on an Image | inside a `Card {story}`, the picture fills the whole card behind the words, like a poster, darkened at the top and foot so the words stay easy to read, and light in the light theme too; the app's row at the foot sits straight on the picture, with no box around it. With `motion: lively` the picture drifts and zooms slowly, like a moving picture: `Image(story.image) {backdrop}` |
| `initials` on a Badge | `Badge(c.name) {initials}` shows a name's first letters in a round badge ("TA" for Tola Ade), each person in their own color: for beside a comment, where there's no photo. Screen readers skip it, since the name is written beside it |
| `wide` | the part shows only when the window is wide (900px and up); a phone leaves it out. For extras a phone has no room for, like smaller stories beside the big one: `Card {clear, wide}`. A glass `wide` Card in a row keeps to 300 at the row's end. An `Input {wide}` in a row is a 300px search box at the row's end, beside a page's name: `Input(search, hint: "Search apps") {wide}`, then show results `if not search is ""` |
| `small` on a Button | a compact pill on the left, 32 tall (in a row too); with `ghost` it is outlined in the app's accent color. A Button with one character, like `Button("‹") → back`, is a round button (screen readers hear "Back") |
| `animate: fade` / `slide-up` / `pop` | appears with motion (Flash warns at 3+ animations on one screen) |

---

## 5. Values that change (state)

Say what something **is**:

```
count is 0
name is ""
darkMode is true
```

Change it with `→`:

```
Button("Add one") → count is count + 1
Text("You tapped " count " times")
```

An `Input` or `Toggle` changes its value by itself:

```
Input(name, hint: "Your name")
Title("Hello, " name | "friend")
```

A `Choice` is a row of pills; its value starts on the first one and changes when you tap another:

```
Choice(category, All, Games, Tools)
Card if category is "All" or app.category is category
```

`Stars(app.rating)` shows the number, then five stars painted up to it, out of 5: 4.7 fills four and most of the fifth. Screen readers hear "4.7 out of 5 stars".

Add `pick` to let people give a rating: `Stars(myStars, pick)` shows five stars to tap. Tapping the third sets `myStars` to 3, then does what → says:

```
Stars(myStars, pick) → Save("ratings", app: app.id, stars: myStars) then: Toast("Thanks for rating")
```

Add `{tiles}` to set a Choice out as a grid of tiles, for picking from many: `Choice(kind, Games, Tools, Health, Money) {tiles}`.

`Video("intro.mp4", about: "A quick look at the app")` plays a short video without sound, on a loop, only while it's on screen. If the phone asks for less motion, it waits for a tap on play. On a computer, the button in its corner makes it bigger; the same button, Esc or a click beside it puts it back.

`Slides(every: 5)` with a Card for each slide indented under it shows one Card at a time, fading to the next every 5 seconds (6 without every:). Dots underneath show which slide it's on and jump to any of them. It waits while the mouse or the keyboard is on it, or the page is out of sight, and stays still on a phone that asks for less motion. A picture in each slide is the same height, so the slides don't jump. Flash wants at least two Cards, and warns below every: 3. `Slides(every: 4, at: page)` keeps the slide showing in `page` (1 for the first), so `Steps(page, "Find it", "Install", "Use it")` beside it lights up in time with the slides, and setting `page` moves them there. A phone on a slide fits the slide, and a picture alone in it is cut to the same height.

`Steps(2, "Sign in", "Your app", Check)` shows a bar of steps: the ones before are done, the one you're on is lit. The first value is a number (1 is the first step) or a step's name, so it can follow a value: `Steps(stage, Sent, "Being checked", Live)`. Step names of more than one word go in quotes.

`Run(myApp)` runs the Glide in a value as a little app of its own, a moment after typing stops. Pair it with a box to type in, and put it in a phone, for tutorials and playgrounds:

```
myApp is ""
Screen(Try)
  Input(myApp, hint: "Type here…") {code}
  Card {phone}
    Run(myApp)
```

While what's typed has a mistake, the last app that worked stays, dimmed, and the mistake shows under it in plain English. The part of Glide that reads Glide only loads on a page with a Run or a box to type Glide in.

The box colors the code, turns `->` into `→`, and marks a mistake in red with what's wrong under it. `Run(myApp, worked: goodApp)` keeps the last code that worked in `goodApp`, so a lesson can wait for `if goodApp has "Title("`. For a Run button, give Run a value of its own: `Button("Run") → ranApp is myApp`, then `Run(ranApp)`.

`Meter(wallet.balance, of: wallet.lastTopUp)` shows a bar filled by how much there is, out of a whole: $12 of $20 fills it 60%. Without `of:` it's out of 100. Color it like anything else, `{green}`, and show a different color with `if` when the value runs low:

```
Meter(wallet.balance, of: wallet.topUp) {green} if wallet.level is "good"
Meter(wallet.balance, of: wallet.topUp) {red} if wallet.level is "low"
```

It never goes below empty or past full, it grows in when it appears and glides when the value changes. Screen readers hear it as a meter, like "60%".

In a `Card {row}`, a Meter fills the room beside its label, and rows of them sit close together: five of these make rating bars.

```
Card {row, clear}
  Text("5 ★") {small, gray}
  Meter(app.fiveStars) {teal}
```

A `Card {clear}` holding only Meters is a stack of thin bars, 5px tall and 3px apart. Put it in a row beside a big number for a ratings summary:

```
Card {row, drop}
  Card {clear}
    Title(app.rating) {42}
    Text(app.ratings " ratings") {small, gray}
  Card {clear}
    Meter(app.fiveStars) {amber}
    Meter(app.fourStars) {amber}
```

`has` asks if text holds other text (any case), or a list holds an item: `Card if app.name has search`, `Badge("Added") if installed has app`.

`installed` is kept for you: every app `install[app]` added, remembered on the phone. A Glide app opened with `?install` on its address offers to install even if the person said Not now before.

`unfinished` is kept for you too: the installed apps whose person hasn't said they're on the home screen yet. A web page can't look at the home screen, so the install steps ask. Give them a way back: `Button("Finish installing") → guide[app] if unfinished has app`. If your app has its own value called `unfinished`, yours is used.

Inside `if`, `is` means "equals": `Badge("Zero") if count is 0`.

**A value that works itself out.** Put `if` straight after a name, at the start of a line outside every Screen, and Glide keeps the answer for you:

```
full if glasses is 8

Screen(Home)
  Title("Well done!") if full
  Button("Drink one") → glasses is glasses + 1 if not full
```

Read it as: *full, if glasses is 8.* It's true while the condition holds and false when it doesn't, and everything that uses it follows along. Use it when the same `if` would be written more than once. You never change it yourself: `→ full is true` is a mistake, and Glide says which line it's worked out on. A long one can carry on below, with `or` or `and` starting the next line:

```
won if a is "X" and b is "X" and c is "X"
  or d is "X" and e is "X" and f is "X"
```

**More than, less than.** `is more than` and `is less than` check a number: `Text("Almost there") if left is less than 10`. Put `not` first to turn it round: `if left is not less than 10`.

**Keep it on the phone.** Put `remember` in front, and the value is still there after the app is closed:

```
remember best is 0
remember glasses is 0 each day
```

Read them as: *remember best is 0* and *remember glasses is 0 each day*. The second starts again at 0 when a new day begins. It stays on this phone only: nothing is sent anywhere, and clearing the browser's data clears it too.

**A list you keep.** Start it with `empty`, then add, change and delete:

```
remember notes is empty
note is ""

Screen(Home)
  Input(note, hint: "Write something")
  Button("Keep it") → Add(notes, text: note) then: note is "" if note is not ""
  List(each n in notes)
    Card {row}
      Text(n.text)
      Button("Done") → Change(notes, n.id, done: true) if not n.done
      Button("Delete") → Delete(notes, n.id)
    Otherwise
      Text("Nothing here yet.")
```

Glide gives every row its own `id`. New ones go at the end; `Add(notes, first, text: note)` puts one at the top. `Delete(notes, done: true)` deletes every row that matches. **No quotes means a list in your app; quotes, like `Add("notes", …)`, mean a table on the internet.**

**Pick at random.** `Random` goes in a value, so what it picked stays picked:

```
dice is Random(1, 6)
Button("Roll") → dice is Random(1, 6)
```

Both ends can come up. `Random("Heads", "Tails")` picks one of the words, and `Random(words)` picks from a list.

**Again and again.** `Every` does something over and over while it's on the screen. With `if`, it runs only while that's true:

```
left is 60
running is false

Screen(Home)
  Title(left) {huge, clock}
  Every("1 second") → left is left - 1 if running and left is more than 0
  Button("Start") → running is true if not running
```

Write seconds, minutes or hours. If the phone sleeps, a wait of a second or more catches up when the app comes back; anything quicker, as in a game, pauses instead. The quickest is `"0.05 seconds"`.

**Find one in a list.** `Find` goes in a value and gives you the first row that fits. If none does, the value is empty:

```
Button("Open") → chosen is Find(each note in notes if note.id is openNote)
Text(chosen.text)
```

**Is there any?** `any … where` asks whether at least one row fits. Put `not` in front for none:

```
Text("Something is overdue") if any task in tasks where task.late
allDone if not any task in tasks where task.done is false
```

**Many rows at once.** `each` inside Change or Delete works on every row that fits, all together. `Random` can fill a row or pick from the ones that fit:

```
Every("1 second") → Change(each rock in rocks, y: rock.y + 1)
  then: Delete(each rock in rocks if rock.y is more than 8)
  then: Add(rocks, x: Random(1, 5), y: 1)
```

**Things that move.** Inside a `Card {board: 5, down: 8}`, give an Image `x:` and `y:` and it stands on that square, counted from the top left. `size: 2` makes it two squares wide. When its numbers change, it slides there; halves are fine too. `Swipe` listens for a finger moving across the screen, or the arrow key that points the same way:

```
lane is 3

Screen(Home)
  Card {board: 5, down: 8}
    Image("ship.svg", about: "Your ship", x: lane, y: 7)
  Swipe(left) → lane is lane - 1 if lane is more than 1
  Swipe(right) → lane is lane + 1 if lane is less than 5
```

`Swipe` takes left, right, up or down. Give people a Button too, for anyone who can't swipe. While someone is typing in a box, the arrow keys are left alone.

**The date.** `today` is today's date, like Wednesday, December 23, 2026, and `yesterday` is the day before. They move on by themselves at midnight. If you make a value called `today`, yours is used.

---

## 6. Data from the internet

```
apps is Data("https://api.example.com/apps")
```

While it loads, a `Loader` shows by itself. If it fails, the `|` fallback is used, or Flash shows a plain-English message.
**Tables (Supabase).** Put your project's address and its publishable key in `app.glide`, then name a table:

```
supabase: "https://abcd.supabase.co"          -- Project Settings → Data API
supabaseKey: "sb_publishable_…"               -- Project Settings → API Keys (never the secret key)

apps is Data("apps")                          -- every row people are allowed to read
top is Data("apps", sort: rating, highest)    -- sort: a column, smallest first; add newest or highest to flip it
star is Data("apps", where: featured, one)    -- where: a yes/no column; one: just the first row
```

A plain word is a table; anything with `/`, `.` or `:` is a file or a web address. What people may read is decided by the table's rules in Supabase, not by the app. With no internet, a finished app shows the last copy of data everyone can read. What someone reads while signed in is never kept on the phone, so it needs the internet. Flash refuses a secret key, because anyone who opens the app could read it.

**Signing in.** With the same two settings, people can sign in with a code sent to their email. There's no password, and the first time makes their account:

```
Input(email, hint: "Your email")
Button("Email me a code") → sendCode[email] then: codeSent is true
Input(code, hint: "The code from the email") if codeSent
Button("Sign in") → signIn[code]
Text("Signed in as " me.email) if signedIn
Button("Sign out") → signOut if signedIn
```

`signedIn` and `me` (`me.email`, `me.id`) are kept for you, and people stay signed in on that phone. In Supabase, the email has to show the code: under Authentication → Emails, put `{{ .Token }}` in the Confirm sign up and Magic link or OTP emails (Supabase lets you change them once your own mail service is set up under SMTP Settings). Without that, the email has a sign-in link instead, and opening it signs people in too. Tables read again by themselves when someone signs in or out.

**Adding a row.** `Add` puts a new row in a table, as whoever is signed in:

```
Button("Send") → Add("submissions", name: appName, link: link) then: Toast("Sent")
```

Each `column: value` fills one column. Who may add is decided by the table's rules in Supabase. If it fails, a Toast says why in plain words, unless you say what to do with `catch:`. Tables using it read again by themselves afterwards.

**Saving a row.** `Save` is like `Add`, but if the row is already there (the same key), it changes it instead of adding another. It suits one-per-person rows, like a profile whose key is whoever is signed in:

```
Button("Save") → Save("profiles", name: myName, bio: bio) then: Toast("Saved")
```

The table's rules in Supabase need to let people both add and change their own row.

**Changing or deleting a row.** `Change` changes one row and `Delete` deletes one. Both take the table's name, then the row's `id`; `Change` also takes each column: its new value:

```
Button("Done") → Change("notes", note.id, done: true)
Button("Delete") → Delete("notes", note.id) then: Toast("Deleted")
```

The table's rules in Supabase decide who may change or delete which rows. If the row isn't there, or isn't yours, Glide says so. To ask "are you sure?" first, put the button in a `Sheet`: tapping a button in a Sheet does its thing and closes the Sheet.

```
Button("Delete") {ghost} → Sheet
  Title("Delete this note?")
  Button("Delete it") {red} → Delete("notes", note.id)
```

For a Sheet with more than one step, put `stay` on the Buttons before the last one: tapping them does their thing and the Sheet stays open for the next step.

```
Button("Sign in") → Sheet {popup}
  Input(email, hint: "Your email")
  Button("Email me a code") {stay} → sendCode[email] then: codeSent is true
  Input(code, hint: "The code from the email") if codeSent
  Button("Sign in") → signIn[code] if codeSent
```

**Asking your own function.** Some work has to happen on a server, like reading another website. Write it as a Supabase Edge Function, then `Ask` it by name and keep its answer in a value:

```
site is ""
Button("Fill in from my app") → site is Ask("read-manifest", link: link) then: appName is site.name
Image(site.icon | "placeholder.png", about: "")
```

Each `name: value` is sent to the function, and whoever is signed in goes with it. If the function answers `{ "error": "…" }`, those words show in a Toast (or use `catch:`).

**Sending files.** `Upload` is a button that picks a picture from the phone and sends it to a Supabase Storage bucket. The value keeps the picture's web address, ready for an `Image` or an `Add`:

```
Upload(logo, to: "listings", hint: "Add your logo")
Upload(shots, many, to: "listings", hint: "Add screenshots")
Upload(clip, video, to: "listings", hint: "Add a short video")
Image(logo | "placeholder.png", about: "Your logo") {icon}
```

`many` picks several pictures and keeps a list of them. `video` takes a video instead of a picture. Each file goes into a folder named after whoever is signed in, so the bucket's rules in Supabase can let people add only to their own folder. Whatever has been added shows under the button, each with a × to take it off.

**A server of your own.** Glide doesn't need Supabase. If you have a server, or a friend who builds them, give its address in `app.glide` instead, and every word above works the same (all but `Upload`, for now):

```
server: "https://api.example.com"

notes is Data("notes")
Button("Send") → Add("notes", text: note)
```

An app uses `supabase:` or `server:`, not both. While you're building, `server: "http://localhost:3000"` reaches a server on your own computer. There's a whole one to copy in [examples/own-server](../examples/own-server/server.mjs), with a small [diary app](../examples/own-server/app/screens/Home.glide) that uses it: people sign in, and only see their own notes.

This part is for whoever writes the server. Everything is JSON:

| In Glide | What the server is sent | What it answers |
|---|---|---|
| `Data("notes")` | `GET /notes` | a list of rows, each with an `id` |
| `Data("notes", where: done, sort: date, newest, first: 5)` | `GET /notes?done=true&sort=date&order=desc&first=5` | the same (it may ignore the extra words: Glide sorts and picks again) |
| `Add("notes", text: note)` | `POST /notes` with `{ "text": … }` | anything |
| `Save("profiles", name: n)` | `PUT /profiles` with `{ "name": … }` | anything; it adds this person's row, or changes the one they have |
| `Change("notes", note.id, done: true)` | `PATCH /notes/7` with `{ "done": true }` | anything |
| `Delete("notes", note.id)` | `DELETE /notes/7` | anything |
| `site is Ask("read-manifest", link: link)` | `POST /read-manifest` with `{ "link": … }` | the answer |
| `sendCode[email]` | `POST /sendCode` with `{ "email": … }` | anything; it emails a code |
| `signIn[code]` | `POST /signIn` with `{ "email": …, "code": … }` | `{ "token": "…", "user": { "id": "…", "email": "…" } }` |
| `signOut` | `POST /signOut` | anything |

- Once someone is signed in, every request carries `Authorization: Bearer` and their token. It's only ever sent to this address.
- To say no in your own words, answer with an error status and `{ "error": "That name is taken." }`. The words show in a Toast. A `401` signs the person out.
- The server has to let your app's address in (its CORS settings), or the browser blocks it.
- The server decides who may read and change what. Never trust the app for that: anyone can send requests without it.

---

## 7. Lists

```
List(each app in apps)
  Card → /detail[app]
    Title(app.name)
    Text(app.tagline) {gray}
```

Read it as: *a list of each app in apps, each one a card…*

Add `swipe` for slides you swipe through, or `tiles` for small tiles side by side: `List(each app in apps, tiles)`.

A table can hand over just its first few rows: `latest is Data("comments", sort: at, newest, first: 3)` keeps the three newest.

Add `if` to keep only some: `List(each app in apps if app.name has search)` shows the apps whose name has what's typed in search, and updates as people type. Read it as: *a list of each app in apps, if the app's name has the search…*

`Otherwise`, indented inside the List, is what shows when there's nothing to list, like no app matching a search:

```
List(each app in apps if app.name has search)
  Card → /detail[app]
    Title(app.name)
  Otherwise
    Text("Nothing matches " search)
```

`.count` is how many a list holds: `Text(shots.count " screenshots")`, or `if shots.count is 0`.

---

## 8. Going places and doing things: `→`

| Write | What happens |
|---|---|
| `→ /apps` | go to the Apps screen |
| `→ /detail[app]` | go to Detail and take `app` with you. Detail names it: `Screen(Detail[app])` |
| `→ count is count + 1` | change a value |
| `→ Toast("Saved!")` | show a pop-up message |
| `→ Sheet( ... )` | open a bottom drawer |
| `→ Notify("Water", "Time for a glass")` | a notification on the phone, from the app itself. The first time, the phone asks if it may; if it can't or isn't allowed, the words show as a Toast. Messages from a server are still to come |
| `→ Notify("Water", "Time for a glass", in: "30 minutes")` | a reminder later: `in:` takes a number and seconds, minutes, hours, days or weeks; `at: "9:00"` (or `"9pm"`) is the next time the clock says that. A Toast says when it's set. The phone keeps it: on time while the app is open, and the moment the app opens again if it was closed |
| `→ back` | go back |
| `→ install[app]` | Get: add the app to `installed` (its icon flies to the My Apps tab). Where the browser can install another site's app (the Web Install API, Edge 158 and up), it installs right there after the person says yes in the browser's box; the install file is `app.manifest` (with `app.manifestId` when the store has it), or `manifest.json` beside `app.url` (where a Glide build puts it). Anywhere else, or if that fails, it opens the app's own site (`app.url`) in a new tab with `?install`, where it offers to go on the home screen straight away. A panel at the top shows the steps for this phone or browser (Share then Add to Home Screen on an iPhone, Install on Android and Chrome, Add to Dock on a Mac), with Open again and two answers: It's on my home screen, or I'll do it later. Until the first one, the app is in `unfinished`. Firefox can't install, so there it just says Done. A web page can't install another site's app itself; each app offers itself on its own site |
| `→ open[app]` | open the app's own site (`app.url`), where it installs itself |
| `→ guide[app]` | show those install steps again, for someone who closed them or lost the icon. It opens no tab by itself and doesn't add the app to `installed` |
| `→ remove[app]` | take it out of `installed` and `unfinished` |
| `→ sendCode[email]` | email a sign-in code (needs `supabase:`) |
| `→ signIn[code]` | check the code and sign in |
| `→ signOut` | sign out on this phone |
| `→ Add("notes", text: note)` | add a row to a table |
| `→ Add(notes, text: note)` | no quotes: add to a list in your app. `Change(notes, n.id, done: true)` and `Delete(notes, n.id)` work the same way |
| `→ dice is Random(1, 6)` | pick a number, a word or something from a list |
| `→ Save("profiles", name: myName)` | add a row, or change it if it's already there |
| `→ Change("notes", note.id, done: true)` | change the row with that id |
| `→ Delete("notes", note.id)` | delete the row with that id |
| `→ site is Ask("read-manifest", link: link)` | ask your Supabase function, keep its answer in `site` |

After an action you can chain more with `then:`, and handle failure with `catch:`:

```
Button("Save") → save[note] then: Toast("Saved") catch: Toast("Could not save. Try again.")
```

**Links.** `Link("Learn more", to: "/first")` opens a screen here; a web address opens in a new tab; an empty address hides it. It can also start an email (`mailto:`), a phone call (`tel:`) or a text message (`sms:`). Any other kind of address hides it too.
A Link or Button whose words are just a network's name (X or X (Twitter), Instagram, YouTube, TikTok, GitHub, Facebook, WhatsApp, Discord, Threads) shows that network's logo in a round button, and screen readers still hear its name.
A Link can hold parts instead of words, and the whole thing becomes one badge:

```
Link(to: "https://example.com")
  Card {clear}
    Text("Made by") {small, gray}
    Image("brand/logo.svg", about: "Example Company")
```

---

## 9. Your own parts and plugins

**Make a part once, use it everywhere.** `Part(Name, …)` names a new part and what it takes; the lines indented under it are what it's made of. Put it in any file; a `parts/` folder (one file per part) keeps them tidy.

```
Part(Weather, city, sky)
  Card {blue}
    Title(city) {large}
    Text("Today: " sky) {gray}

Screen(Home)
  Weather("Lagos", "Sunny")
  Weather(city: "Oslo", sky: "Rain")
```

- What it takes are names starting with a small letter. Give them in order, or by name with `city:`.
- Given a value's name, a part follows it and can change it: `Counter(count)` with `→ n is n + 1` inside changes `count`.
- In a List, give it the row: `List(each pet in pets)` then `PetCard(pet)`, and inside, `pet.name` works.
- `{ }`, `→` and `if` on a use go onto the part (when it's made of one line): `Weather("Lagos", "Sunny") {tilt} if showWeather`.
- A part's name can't be one of Glide's own (Card, Button…), and it can't use itself.

**Plugins** are parts and actions someone else made, kept in `plugins/`. Add one from Glide's gallery:

```
glide add confetti      → Confetti: a burst of colored paper
glide add share         → Share("words", "link"): the phone's share sheet (or copies the link)
glide add cards         Stat(8, "glasses today"), Quote("words", "who"), Tip("words")
glide add location      → place is Location: where the person is, as place.lat, place.lng and place.map
glide add listen        → note is Listen: turns what someone says into words (Chrome, Edge and Safari)
glide add speak         → Speak("words"): reads the words out loud; Speak("") stops
glide add print         → Print: prints the screen, or saves it as a PDF
glide add calendar      → Calendar("Party", on: "31 December", at: "9pm", place: "Lagos"): an event for their calendar
```

`glide add` on its own lists them. A plugin is just a folder: open its `.glide` file to see how it's made, and change it if you like.

**Plugins that answer.** Some plugins find something out. Keep the answer in a value, and use it like any other:

```
place is empty

Button("Where am I?") → place is Location then: Toast("Found you")
Link("See it on a map", to: place.map)
```

If the person closes it without answering, the value stays as it was and nothing after `then:` runs. If it can't work (they said no to the microphone, say), a Toast says why, or `catch:` runs. A plugin's name on its own after `is` means its answer, so if you only want the word, put it in quotes: `tab is "Location"`.

**Actions in JavaScript.** For things plain Glide can't do yet, a plugin can bring an action written in JavaScript:

```
Action(Confetti, from: "plugins/confetti/confetti.js")
Button("I did it") → Confetti then: Toast("Well done!")
```

The file's default export is a function. It's given what's in `( )` (and `{ name: value }` for named values). If it gives back a promise, the chain waits and `catch:` runs if it fails; if it gives back words, they show in a Toast. Used as `→ code is Scan`, whatever it gives back is the answer that's kept, and giving back nothing means they closed it. To say what went wrong, throw an `Error` with plain words. The file must be inside your app's folder.

**A plugin with settings.** If a plugin needs something from the app, like a map service's public key, name it with `needs:`. The app sets it in `app.glide`, and the function finds it with the named values, last:

```
Action(Map, from: "plugins/map/map.js", needs: mapKey)      -- in the plugin
mapKey: "pk_123"                                            -- in app.glide
```

If it isn't there, Glide says which setting to add. A secret key is refused, because anyone who opens the app could read it. JavaScript actions work in `glide run` and `glide build`, not in the Sandbox. A plugin's JavaScript runs inside your app, so only add plugins you trust, and read the file first.

**Make your own plugin.** In your app's folder:

```
glide plugin new wave        starts plugins/wave, with a small plugin that already works
glide plugin check wave      says if it's ready to share, and what to fix if not
```

`wave.glide` says what the plugin is called and how to use it; `wave.js` says what it does. Change them while `glide run` is on, and the app updates.

**Plugins other people made.** `glide add` also finds plugins that people have shared. Someone reads each one before it goes in the list, and `glide add` only takes the exact files that were read. That helps, but it isn't a promise: a plugin's JavaScript can see everything in your app, so read it too. If a plugin is taken out of the list later, `glide run` tells you.

---

## 10. When things go wrong

```
Screen(Home, fallback: Error)        -- if the whole screen fails, show the Error screen
Image(app.cover | placeholder.png)   -- if the picture is missing, use this one
```

Flash's errors are always plain English with the line number:

```
Line 4: I don't know "Buton". Did you mean Button?
Line 9: Sizes don't use px. Write {24} or {large}.
```

Red mistakes stop the build. Amber notes don't, but are worth reading:

- **Values must be set up** before they're used: `count is 0`, `each app in apps`, or by an `Input(name)` / `Toggle("Dark mode", darkMode)`, which set up their own value.
- **Pictures need a description** for people who can't see them: `Image(app.cover, about: "The app's cover")`.
- **A picture for the light look**: `Image("home.jpg", light: "home-light.jpg", about: "The Home screen")`. The second picture shows while the app looks light, and it changes by itself when the device does. Leave `light:` out and one picture is used for both.
- **More than 2 animations** on one screen gets a gentle note.
- Each component only understands its own `word:` settings: `Screen(fallback:)`, `Input(hint:)`, `Image(about:, fallback:)`.

---

## 11. ✅ Decided (Dec 4 2026)

1. **Comments.** Notes for humans that Flash ignores. **Decided:** `--` (two dashes), like in the examples above.
   `Title("Hi")  -- this is the big heading`
2. **Typing the arrow.** `→` is hard to type on most keyboards. **Decided:** `->` is also accepted, and Sandbox turns it into `→` as you type.
3. **Text joining.** In `Text("You tapped " count " times")`, words sit side by side with no `+`. **Decided:** no symbol needed.
4. **Built-in actions in Milestone 1 (decided):** go to a screen, `back`, change a value, `Toast`, `Sheet`. `install[app]` comes with Drop Store.
5. **Code is a tree (decided Dec 4, your feedback).** What's inside a component goes on the indented lines below it, not inside `( )`. `( )` keeps a component's own values. The old one-line `( )` style still works for short things.
