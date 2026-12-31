# Contributing

Fixes, models, translations and ideas are welcome. You don't need to ask before a small fix. For something bigger, open an [issue](https://github.com/Krixishere/kroak-code/issues/new/choose) first, so that you don't build what can't be taken in.

## What to change where

| You want to | Change |
| --- | --- |
| Add a model or a service | A file in [`models/`](models/README.md). No code needed |
| Fix what the desktop has of its own | `app/`, `src-tauri/` |
| Fix the chat, the editor or another part that the site has too | `site/`. The owner carries it over to the site, where these files come from |
| Correct the Polish, or a text | `app/lib/code/words.ts`, `site/lib/code/pl.ts` |

## How it goes

1. Fork the repository and make a branch.
2. Change one thing. Build and test it as described in the [README](README.md#build-it):

   ```bash
   npm ci
   npm run models
   npm run licences
   npm run check
   npx tauri build --debug --no-bundle
   npm test
   ```

   `npm test` runs on Linux only. On another system leave it out: GitHub runs it for you.
3. Open a pull request, and say what changes and how you tried it.
4. For your first one, the owner has to let the tests start. Then a bot reads the change and writes a comment. It says what has to be fixed first and what the owner should look at. Push a new commit, and it looks again.
5. The owner reads it, and approves it or says what is missing. Nothing is taken in without that approval, whatever the bot says. A new commit needs a new approval.
6. It comes out with the next version.

## What isn't taken in

- Keys, passwords, programs and archives
- Code nobody can read: minified, packed, or with hidden letters
- Tracking, ads, or anything that sends data where the person didn't choose to
- A weaker protection of keys, projects or the computer, also behind a setting
- A new dependency for what a few lines can do
- Anything that isn't open source, also when it costs nothing. `npm run licences` checks the packages; for code, pictures and typefaces say where they are from
- Changes you can't explain. An AI may help you write them, but you answer for every line

## Style

Look at the code around yours and do the same. New words on the screen need their Polish line in `app/lib/code/words.ts`; if you don't speak Polish, say so and somebody adds it.

By sending a pull request you agree that your part comes under the [MIT licence](LICENSE) of the project, and you confirm that you may give it. Everybody here follows the [code of conduct](CODE_OF_CONDUCT.md). For a security hole, read [SECURITY.md](SECURITY.md) first.
