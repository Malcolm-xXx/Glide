# Helping with Glide

Thank you for helping. Small fixes are welcome.

## Set up

You need [Node](https://nodejs.org) 20 or newer, and Git.

```sh
git clone https://github.com/Malcolm-xXx/Glide.git
cd Glide
npm install
npm test
npm run studio
```

`npm test` runs all the tests. `npm run studio` starts Glide Sandbox, a playground, at `http://localhost:5173/`.

## Tests

Name each test with a plain-English sentence, so anyone can see what broke. For example:

```ts
it("two commas in a row", () => ...)
it("if with nothing after it", () => ...)
```

If you fix a bug, add a test for it.

## New words in the language

Every new word must read aloud as a sentence. `Badge("New") if app.isNew` reads as "a badge that says New, only when the app is new".

Please open an issue before you write any code for a new word. We talk about how it sounds first. The language is described in [docs/LANGUAGE.md](docs/LANGUAGE.md).

## Pull requests

- Keep them small. One thing in each.
- Run `npm test` first.
- Ask before adding a new dependency. Open an issue and say why it is needed.
- The maintainer reviews every change before it is merged.

## Report a bug

Open an issue and choose the bug form. Tell us what you did, what you expected, and what happened. A few lines of `.glide` that show the problem help a lot.

For security problems, do not open an issue. See [SECURITY.md](SECURITY.md).

## Questions

Ask in [GitHub Discussions](https://github.com/Malcolm-xXx/Glide/discussions).

Please follow our [code of conduct](CODE_OF_CONDUCT.md).
