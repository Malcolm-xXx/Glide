# Writing Glide

This app is written in Glide, a small language that reads like plain English and makes web apps people can install on a phone. Glide is not JavaScript, React, HTML or Python. Use only what is in this guide. If something isn't here, look in the full rulebook before you guess: https://github.com/Malcolm-xXx/Glide/blob/master/docs/LANGUAGE.md

## How to work

1. Read `app.glide` and the files in `screens/` first.
2. Make the change in the `.glide` files. Never edit `.glide/` or `dist/`: Glide makes those.
3. Run `npm run build` (run `npm install` once before the first time). It prints every mistake with its file and line, in plain English, and stops if there are any.
4. Fix what it says and build again until there are no mistakes. Read the notes marked `!` too.
5. The build can't tell whether the app does what was asked. Reread your code as English sentences, and check that every `→ /screen` has a Screen.

To see the app while working, the person runs `npm run dev`.

## Files

```
app.glide            name, theme, Nav, and values more than one screen uses
screens/Home.glide   one Screen in each file; Home opens first
parts/               your own parts, if any
public/              pictures, fonts and data files: Image("cover.png") reads public/cover.png
```

All the files are read together, so a value set in one file works in every screen. Give each value a different name.

## The rules

- A line is one thing: `Name(its values) {how it looks} → what it does if when`. Only the name is needed.
- What is inside goes on the lines below, indented two spaces. There are no closing tags or braces.
- Components start with a capital letter. Your own values start with a small letter.
- Words go in double quotes. Words and values side by side are joined: `Text("You have " count " left")`.
- `is` sets a value. There is no `=`. Set every value up before you use it, at the start of a line outside every Screen.
- `→` means "does" or "goes to". You can type `->` instead.
- `then:` adds another action: `→ count is 0 then: Toast("Cleared")`.
- `if` goes at the end of the line it is for. There is no `else`: write a second line with the opposite `if`.
- An `if` hides the whole line until it is true. On a Button it hides the Button and covers every `then:`, so to do two different things, write two Buttons.
- `--` starts a comment.
- Sums use `+ - * /` with a space on each side, and `( )` to group. An `if` can't use `( )` to group, and `and` is worked out before `or`: `a and b or c` means "both a and b, or else c".

## A small app

```glide
name: "Water"
theme: auto

remember glasses is 0 each day
full if glasses is 8

Screen(Home)
  Title("Water today") {huge}
  Card
    Title(glasses " of 8 glasses")
    Meter(glasses, of: 8) {blue}
    Button("I drank one") → glasses is glasses + 1 if not full
    Text("Well done!") {green} if full
  Button("Start again") {ghost} → glasses is 0 if glasses is more than 0
```

`remember` keeps a value on the phone after the app closes. Add `each day` to start again when a new day begins. Without `remember`, a value is forgotten when the app closes. `full if glasses is 8` is a value Glide works out by itself.

## A list people add to

```glide
remember tasks is empty
task is ""

Screen(Home)
  Title("My tasks") {huge}
  Card
    Input(task, hint: "What needs doing?")
    Button("Add") → Add(tasks, text: task, done: false) then: task is "" if task is not ""
  List(each t in tasks)
    Card {row}
      Text(t.text)
      Button("Done") {small} → Change(tasks, t.id, done: true) if not t.done
      Badge("Done") {green} if t.done
      Button("Delete") {small, ghost} → Delete(tasks, t.id)
    Otherwise
      Text("Nothing to do yet.") {gray}
  Text(tasks.count " in total") {gray} if tasks.count is more than 0
```

Every row gets its own `id`. `Add(tasks, first, text: task)` puts a new row at the top. No quotes around `tasks` means a list in this app; quotes mean a table on the internet. A list has `.count` but no total: to add numbers up, keep a second value and change it in the same action.

## Counting what is left, and choosing what to show

```glide
remember chores is empty
remember left is 0
chore is ""
show is "All"

Screen(Home)
  Text(left " left to do") {gray}
  Input(chore, hint: "What needs doing?")
  Button("Add") → Add(chores, text: chore, done: false) then: left is left + 1 then: chore is "" if chore is not ""
  Choice(show, All, "Not done")
  List(each c in chores if show is "All" or not c.done)
    Card {row}
      Text(c.text)
      Button("Done") {small} → Change(chores, c.id, done: true) then: left is left - 1 if not c.done
      Button("Delete") {small, ghost} → Delete(chores, c.id) then: left is left - 1 if not c.done
      Button("Delete") {small, ghost} → Delete(chores, c.id) if c.done
    Otherwise
      Text("Nothing here.") {gray}
```

There are two Delete buttons because only an unfinished chore changes `left`. With one, a finished chore could never be deleted. `chores is empty` after a `→` clears a whole list. A choice of two or more words goes in quotes.

## More than one screen

```glide
name: "Recipes"

Nav
  Home → /
  Settings → /settings

recipes is Data("recipes.json")
search is ""
remember quiet is false

Screen(Home)
  Title("Recipes") {huge}
  Input(search, hint: "Search")
  List(each r in recipes if r.name has search)
    Card → /recipe[r]
      Image(r.photo | "placeholder.png", about: r.name)
      Title(r.name)
    Otherwise
      Text("Nothing matches " search)

Screen(Recipe[r])
  Title(r.name) {huge}
  Text(r.steps)
  Button("Back") {ghost} → back

Screen(Settings)
  Title("Settings") {huge}
  Card
    Toggle("Quiet mode", quiet)
```

`Screen(AddNote)` opens with `→ /add-note`. `→ /recipe[r]` takes the row along. `Data("recipes.json")` reads `public/recipes.json`, a list of rows like `[{ "name": "Jollof rice", "photo": "jollof.jpg", "steps": "…" }]`. That is how you give an app starting data: Glide has no way to write a list in the code. `|` means "or, if missing".

To search and pick a category together, give each row a list of the choices it belongs to, like `"kinds": ["All", "Drinks"]`:

```glide
items is Data("items.json")
search is ""
kind is "All"

Screen(Home)
  Input(search, hint: "Search")
  Choice(kind, All, Drinks, Snacks)
  List(each i in items if i.name has search and i.kinds has kind)
    Card
      Title(i.name)
      Text("₦" i.price) {money}
    Otherwise
      Text("Nothing matches.") {gray}
```

`{money}` writes 1200 as 1,200.00. Put the currency sign in yourself.

## Asking for a number, and choices

```glide
bill is ""
tip is 10
people is 2
kind is ""

Screen(Home)
  Title("Split it") {huge}
  Card
    Input(bill, hint: "0.00") {number}
    Choice(kind, Equal, Treat)
    Button("Add a person") → people is people + 1
    Button("One fewer") {ghost} → people is people - 1 if people is more than 1
  Card if kind is "Equal" and bill is not ""
    Title((bill + bill * tip / 100) / people) {money, huge}
    Text("each, for " people " people") {gray}
  Text("This one is on you.") if kind is "Treat"
```

## A timer, chance and pop-ups

```glide
left is 60
running is false
dice is 1

Screen(Home)
  Title(left) {huge, clock}
  Every("1 second") → left is left - 1 if running and left is more than 0
  Button("Start") → running is true if not running
  Button("Pause") → running is false if running
  Card
    Title("You rolled " dice)
    Button("Roll") → dice is Random(1, 6)
  Button("Start over") {ghost} → Sheet
    Title("Start over?")
    Button("Yes") {red} → left is 60 then: running is false
    Button("Keep going") {ghost} → back
```

A Sheet closes by itself after a Button in it is tapped.

## Parts you can use

| Part | Example |
|---|---|
| Words | `Title("Hi") {large}`, `Text("Hello") {gray}`, `Badge("New") {teal}` |
| Boxes | `Card`, `Card {row}` side by side, `Card {clear}` without its glass box, `Divider` |
| Tapping | `Button("Go") → /next`, `Link("Read more", to: "https://example.com")` |
| Asking | `Input(name, hint: "Your name")`, `Toggle("Dark mode", dark)`, `Choice(size, Small, Large)`, `Stars(rating, pick)` |
| Pictures | `Image("cat.jpg", about: "A sleeping cat")`: always say what the picture shows |
| Numbers | `Meter(done, of: 10)`, `Steps(2, "Sign in", "Pay", Done)` |
| Lists | `List(each app in apps)` with the row's parts indented under it, then `Otherwise` |
| Found on Google | `address: "https://example.com"` in `app.glide`, then `Screen(Learn, title: "Learn to cook", about: "Ten short lessons.")`: plain words only |

**Looks, inside `{ }`:** `small normal large huge giant`, `bold`, `teal amber red blue purple coral green pink gray white black`, a color like `#7C5CFF`, `ghost` for an outlined button, `money`, `clock`, `animate: fade`. `size: 30` or `size: 150%` (100% is normal words), a softer color `teal 70%`, less thick `bold 40%`, `left` `center` `right` (on a Card, for everything inside it), a corner of its Card, or of the screen when it sits straight on a Screen: `top left` `top right` `bottom left` `bottom right`, `space: 20` for room around a part, `move: left 20` for a small nudge. Never write a number alone, like `{30}`. There is no CSS: gaps between parts, light and dark themes, and wide screens are done for you.

**After `→`:** `/screen`, `back`, `value is …`, `Toast("Saved")`, `Sheet`, `Add`, `Change`, `Delete`, `Notify("Water", "Time for a glass", in: "30 minutes")`.

**After `if`:** `is`, `is not`, `is more than`, `is less than`, `has`, `and`, `or`, `not`. There is no "at least": for 30 or more, write `is more than 29`.

## Making your own part

```glide
Part(Weather, city, sky)
  Card {blue}
    Title(city) {large}
    Text("Today: " sky)

Screen(Home)
  Weather("Lagos", "Sunny")
  Weather(city: "Oslo", sky: "Rain")
```

## Plugins

Run `npx glide add <name>` in the app's folder first, or the word won't work. Only these exist: don't make up others.

| Add | What you can write |
|---|---|
| `confetti` | `→ Confetti` |
| `share` | `→ Share("words", "link")` |
| `cards` | `Stat(8, "glasses today")`, `Quote("words", "who")`, `Tip("words")` |
| `location` | `→ place is Location`, then `place.lat`, `place.lng`, and `place.map` for a Link |
| `listen` | `→ note is Listen`, what they said as words |
| `speak` | `→ Speak("words")` reads out loud, `→ Speak("")` stops |
| `print` | `→ Print` prints the screen or saves a PDF |
| `calendar` | `→ Calendar("Party", on: "31 December", at: "9pm", place: "Lagos")` |

Set up the value first, like `place is empty` or `note is ""`. If Glide says a plugin needs a setting, add it to app.glide, like `mapKey: "pk_123"`.

## Mistakes to avoid

| Not this | This |
|---|---|
| `count = 0` | `count is 0` |
| `if count > 5` | `if count is more than 5` |
| `if` on its own line with parts under it | `Card {clear} if signedIn`, with the parts inside the Card |
| `else` | a second line: `Text("Sign in first") if not signedIn` |
| `items is ["a", "b"]` | `remember items is empty`, or `Data("items.json")` |
| `Button("Add", onClick: …)` | `Button("Add") → count is count + 1` |
| `{font-size: 20px}` | `{size: 20}` or `{large}` |
| `on is not on` | two Buttons, one `if on` and one `if not on`, or a `Toggle` |
| `if a and (b or c)` | no `( )` in an `if`: see "More than one screen" for search with a category |
| `<div>`, `import`, `function` | none of these exist in Glide |

## Keep people safe

- Never put a password or a secret key in a `.glide` file. Everyone who opens the app can read it.
- What `remember` keeps stays on that phone only. Tell the person if they expect it on another phone.
- For shared data and signing in, read "Data from the internet" in the full rulebook. Don't invent an address or a table.
