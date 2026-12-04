# ◈ The Glide language: spec v0

> If you can describe it, you can build it.

This is the rulebook Flash (the Glide compiler) follows. Every rule must pass the mantra test: **read it out loud and it makes a sentence.**

Status: **v0, approved Dec 4 2026.** This is the rulebook for batch 2 onward.

---

## 1. Files

```
my-app/
  app.glide          ← the app's name, theme, font, Nav, and shared values
  screens/
    Home.glide       ← one Screen per file
    Detail.glide
  fonts/             ← optional: your own font files
  images/            ← optional: your pictures
```

`app.glide` example:

```
name: "Pulse Notes"
theme: auto                         -- dark, light or auto (follows the phone)
font: "fonts/MyBrand.woff2"         -- optional; leave out to use the phone's own font

Nav(bottom, Home → /, Apps → /apps, Saved → /saved, Profile → /profile)

signedIn is false
```

---

## 2. The 12 symbols

| Symbol | Say it as | Example |
|---|---|---|
| `( )` | contains | `Card( Title("Hi") )` (a card that contains a title) |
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

## 3. Components

A component is a capitalized word followed by `( )`:

```
Name( what it contains ){ how it looks } → what it does  if when
```

Only the name and `( )` are required. Everything else is optional, in this order.

The 15 components: **Screen · Nav · Card · Title · Text · Button · Image · Badge · Input · List · Toggle · Divider · Loader · Toast · Sheet**

Trailing commas are fine. Line breaks and indentation are just for reading, so Flash doesn't care about them.

---

## 4. How things look: `{ }`

| Write | Means |
|---|---|
| `small` `normal` `large` `huge` `giant` | text size 12 · 16 · 24 · 32 · 48 |
| a number, e.g. `{20}` | that size (never write `px`; Flash will tell you) |
| a color name: `teal amber red blue purple coral green pink gray white black` | text color (button color for Button) |
| a hex: `#00C9A7` | the same, exact color |
| `bold` | thick text |
| `ghost` | outline-only button |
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

Inside `if`, `is` means "equals": `Badge("Zero") if count is 0`.

---

## 6. Data from the internet

```
apps is Data("https://api.example.com/apps")
```

While it loads, a `Loader` shows by itself. If it fails, the `|` fallback is used, or Flash shows a plain-English message.
(Supabase tables like `Data("apps")` arrive with Drop Store.)

---

## 7. Lists

```
List(each app in apps,
  Card( Title(app.name), Text(app.tagline){gray} ) → /detail[app]
)
```

Read it as: *a list of each app in apps, each one a card…*

---

## 8. Going places and doing things: `→`

| Write | What happens |
|---|---|
| `→ /apps` | go to the Apps screen |
| `→ /detail[app]` | go to Detail and take `app` with you |
| `→ count is count + 1` | change a value |
| `→ Toast("Saved!")` | show a pop-up message |
| `→ Sheet( ... )` | open a bottom drawer |
| `→ back` | go back |

After an action you can chain more with `then:`, and handle failure with `catch:`:

```
Button("Save") → save[note] then: Toast("Saved") catch: Toast("Could not save. Try again.")
```

---

## 9. When things go wrong

```
Screen(Home, fallback: Error)        -- if the whole screen fails, show the Error screen
Image(app.cover | placeholder.png)   -- if the picture is missing, use this one
```

Flash's errors are always plain English with the line number:

```
Line 4: I don't know "Buton". Did you mean Button?
Line 9: Sizes don't use px. Write {24} or {large}.
```

---

## 10. ✅ Decided (Dec 4 2026)

1. **Comments.** Notes for humans that Flash ignores. **Decided:** `--` (two dashes), like in the examples above.
   `Title("Hi")  -- this is the big heading`
2. **Typing the arrow.** `→` is hard to type on most keyboards. **Decided:** `->` is also accepted, and Studio turns it into `→` as you type.
3. **Text joining.** In `Text("You tapped " count " times")`, words sit side by side with no `+`. **Decided:** no symbol needed.
4. **Built-in actions in Milestone 1 (decided):** go to a screen, `back`, change a value, `Toast`, `Sheet`. `install[app]` comes with Drop Store.
