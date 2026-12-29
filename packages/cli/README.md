[![Glide: write apps in plain English](https://raw.githubusercontent.com/Malcolm-xXx/Glide/master/docs/images/banner.jpg)](https://glidelang.dev)

# ◈ @glide-dev/cli

The `glide` command. Glide is a plain-English language for making installable web apps.

Start a new app with `npm create glide my-app`. Inside the app:

```sh
npm run dev              # glide run
npm run build            # glide build
npm run preview          # glide preview
npx glide add confetti
```

`glide ai` adds a guide that teaches AI coding tools to write Glide. New apps already have it, and your own notes stay. After you update Glide, `npm run dev` and `npm run build` update the guide too.

**New versions.** `npm run dev` tells you when a newer Glide is out, at most once a day for each app. It only asks npm for the latest version number: Glide sends nothing about you or your app, and never updates by itself. Your finished app never does this. To switch it off, set `GLIDE_UPDATES=off` on your computer.

`npx glide publish` puts your app online and gives you its address. Pick Cloudflare, Netlify or Vercel, where you get your own free account, or let Glide make the files and put them on any web host yourself. Run it again to update the app. `npx glide publish --domain=www.mywater.com` helps you use your own domain. It needs Node 22.19 or newer for Cloudflare.

Needs Node 20 or newer. [Read more](https://github.com/Malcolm-xXx/Glide#readme). MIT license.

[Lessons](https://glidelang.dev/learn), [docs](https://glidelang.dev/docs) and [questions](https://github.com/Malcolm-xXx/Glide/discussions).
