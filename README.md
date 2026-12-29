<p align="center"><a href="https://glidelang.dev"><img src="docs/images/banner.jpg" alt="Glide: write apps in plain English. Seven lines of Glide beside the water app they make, with Ray the manta ray." width="100%"></a></p>

<p align="center">
  <a href="https://glidelang.dev"><b>Website</b></a> &nbsp;&nbsp;
  <a href="https://glidelang.dev/learn"><b>Lessons</b></a> &nbsp;&nbsp;
  <a href="https://glidelang.dev/docs"><b>Docs</b></a> &nbsp;&nbsp;
  <a href="https://drop.glidelang.dev"><b>Apps made with Glide</b></a> &nbsp;&nbsp;
  <a href="https://github.com/Malcolm-xXx/Glide/discussions"><b>Ask a question</b></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/create-glide"><img src="https://img.shields.io/npm/v/create-glide?label=npm&color=5bc8a8" alt="The newest version on npm"></a>
  <a href="https://github.com/Malcolm-xXx/Glide/actions"><img src="https://img.shields.io/badge/tested_on-Mac,_Windows,_Linux-5bc8a8" alt="Tested on Mac, Windows and Linux"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-5bc8a8" alt="MIT license"></a>
</p>

# Glide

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

This is the water counter in the picture above. Put it in `screens/Home.glide`, in place of what is there:

```
glasses is 0

Screen(Home)
  Title("Water today") {huge}
  Card
    Title(glasses " glasses")
    Button("I drank one") → glasses is glasses + 1
```

Read it out loud and you have read the whole app: a big title, a card with how many glasses you have had, and a button that adds one.

## The Glide mantra

Everything in Glide is built to follow these six lines:

1. Everybody a developer.
2. If you can describe it, you can build it.
3. Every decision must be readable out loud.
4. Zero coding knowledge needed to use it.
5. If a beginner would be confused, simplify it.
6. We are building a better and faster way to build PWAs (apps that install from the web).

## Made with Glide

<p align="center"><a href="https://drop.glidelang.dev"><img src="docs/images/apps.jpg" alt="Five apps made with Glide: Little Wins, Ludo, Split It, Orbit Run and Sip" width="100%"></a></p>

These are real apps, written in Glide. Try them in [Drop](https://drop.glidelang.dev), the store for Glide apps.

## Commands

| Command | What it does |
|---|---|
| `glide create my-app` | Makes a new app in the folder `my-app` |
| `glide run` | Opens your app, and updates it every time you save |
| `glide build` | Makes the finished app in `dist/`. It can be installed and works offline |
| `glide preview` | Opens the finished app, so you can try installing it. Build first |
| `glide add confetti` | Adds a plugin to your app. `glide add` on its own lists them |
| `glide plugin new wave` | Starts a plugin of your own. `glide plugin check wave` says if it's ready to share |
| `glide ai` | Adds a guide that teaches AI coding tools to write Glide. New apps already have it |
| `glide publish` | Puts your app online and gives you its address |

Inside your app's folder, run them like this:

```sh
npm run dev         # glide run
npm run build       # glide build
npm run preview     # glide preview
npx glide add confetti
npx glide ai
npx glide publish
```

**New versions.** `npm run dev` tells you when a newer Glide is out, at most once a day for each app. It only asks npm for the latest version number: Glide sends nothing about you or your app, and never updates by itself. Your finished app never does this. To switch it off, set `GLIDE_UPDATES=off` on your computer.

The guide for AI tools stays up to date: after you update Glide, `npm run dev` and `npm run build` update the guide too.

**Put it online.** `npx glide publish` builds your app, asks where it should live, and puts it there. The first time, your browser opens so you can make a free account or sign in. After that, the same line updates the same address.

| Where | What its free plan is for |
|---|---|
| Cloudflare | Any app. The one we suggest |
| Netlify | Up to 20 updates a month |
| Vercel | Personal apps that don't make money |
| GitHub | Personal apps, not a business. Everyone can read your code |
| Do it myself | Glide makes the files in `dist/`, and you put them on any web host |

- Know already? Name it: `npx glide publish netlify`. For the last one, `npx glide publish me`.
- Your own domain: `npx glide publish www.mywater.com` says what to press and what to type, then checks it.
- GitHub puts your app online again each time you send it a change. Glide writes the file it needs, `.github/workflows/glide.yml`, and says which buttons to press.
- It needs Node 22.19 or newer for Cloudflare, 22.13 for Netlify and 22 for Vercel. It only runs when you type it: it sends the files in `dist/` to your own account, and nothing to us.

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

- [Ten short lessons](https://glidelang.dev/learn)
- [The Glide language](docs/LANGUAGE.md)
- [How to help](CONTRIBUTING.md)

## License

The code is under the [MIT license](LICENSE).

The MIT license does not cover the Glide name, the ◈ logo, or Ray the manta ray mascot. If you make a fork, please use your own name and logo.
