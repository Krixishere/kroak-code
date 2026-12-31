# Security

## Tell us about a hole

Please [report it privately](https://github.com/Krixishere/kroak-code/security/advisories/new). Only the owner of the project reads it there. Don't open an issue or a pull request for it: everybody would see it before there is a fix.

Say what somebody could do with it, how you got there, and which version and system you used. Use an account and a computer of your own, and never the data of other people.

This is a small project. You will hear back as soon as somebody has read it, normally within a week, and again when a fix is out. If you like, you are named in the notes of the release.

## Which versions get fixes

The newest one. The app updates itself, so that is the one people have.

## What counts

- A key, a token or a conversation gets somewhere it shouldn't
- A project that the AI built reaches the app, the disk or another project
- The AI runs a command or touches a file without the permission that the settings promise
- An update is taken that wasn't signed with the key of this project
- A pull request can change what GitHub publishes without an approval

What the AI does after you chose **Works on its own** isn't a hole: a command can then do whatever you can.

## How the project is guarded

- Nobody can push to `main` but the owner. Everything else is a pull request that needs the owner's approval, and a new commit takes the approval away again.
- A [bot](.github/bot/look.mjs) reads each pull request without running it. It stops keys, hidden letters and programs, and points at new addresses, dependencies and the places where keys are handled.
- Tests from forks run without any secret. The actions they use are pinned to exact commits.
- CodeQL reads the code on every change and once a week. New dependencies are checked against known holes.
- Microsoft Defender and ClamAV go through the files of a release before it comes out, and once a week after that. GitHub signs which commit each file was built from. [How to check it](SAFETY.md).
- Updates are signed, and the app refuses any other.
