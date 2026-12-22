# ◈ Glide

If you can describe it, you can build it.

Glide is a plain-English language for making installable web apps (also called PWAs). You write short lines that say what is on the screen and what happens when someone taps. Glide turns them into an app that people can install on a phone or computer, and that works offline.

## Quick start

You need [Node](https://nodejs.org) 20 or newer.

```sh
npm create glide my-app
cd my-app
npm install
npm run dev
```

Your app opens at the address shown in the terminal. Change a `.glide` file, save, and the page updates. If there is a mistake, Glide tells you in plain English.

A new app has these files:

```
app.glide                the app's name, theme and Nav
screens/Home.glide       the first screen
screens/Settings.glide   the second screen
public/                  pictures and fonts
```

## A small app

This is a water counter. Put this in `app.glide`:

```
name: "Water"
theme: auto

glasses is 0
```

And this in `screens/Home.glide`:

```
Screen(Home)
  Title("Water today") {huge}
  Card
    Title(glasses " glasses")
    Button("I drank one") → glasses is glasses + 1
```

It shows a big title and a card. The card shows how many glasses you have had. Each tap on the button adds one.

If you started from a new app, also delete `screens/Settings.glide`. The starter's Nav is gone from this `app.glide`, so that screen is no longer linked.

## Commands

| Command | What it does |
|---|---|
| `glide create my-app` | Makes a new app in the folder `my-app` |
| `glide run` | Opens your app, and updates it every time you save |
| `glide build` | Makes the finished app in `dist/`. It can be installed and works offline |
| `glide preview` | Opens the finished app, so you can try installing it. Build first |
| `glide add confetti` | Adds a plugin to your app. `glide add` on its own lists them |
| `glide publish` | Does not send anything yet |

Inside your app's folder, run them like this:

```sh
npm run dev         # glide run
npm run build       # glide build
npm run preview     # glide preview
npx glide add confetti
```

`glide publish` is not ready. It only prints a message. For now, you can put the files in `dist/` on any web host.

## What is in this repo

| Folder | What it is |
|---|---|
| `packages/flash` | Flash, the compiler. It turns `.glide` files into JavaScript |
| `packages/runtime` | The code a Glide app runs on: parts of the screen and their look |
| `packages/3d` | 3D models, loaded only by screens that use them |
| `packages/cli` | The `glide` command |
| `packages/create-glide` | What `npm create glide` runs |
| `apps/studio` | Glide Sandbox, a playground for trying the language |

## Learn more

- [The Glide language](docs/LANGUAGE.md)
- [How to help](CONTRIBUTING.md)

## License

The code is under the [MIT license](LICENSE).

The MIT license does not cover the Glide name, the ◈ logo, or Ray the manta ray mascot. If you make a fork, please use your own name and logo.
