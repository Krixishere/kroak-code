# Code signing policy

**The installer for Windows isn't signed yet.** The project is getting ready to apply to SignPath Foundation. Once it is accepted, this will hold for every new version, and until then Windows warns you before it installs the app:

> Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org)

## Who does what

- Committer and reviewer: [Krixishere](https://github.com/Krixishere). Changes by anybody else come as pull requests and are taken in only after this review.
- Approver: [Krixishere](https://github.com/Krixishere). Every signature is approved by hand.

## What is signed

The program and its installer, both built by [GitHub Actions](.github/workflows/release.yml) from the commit that the release names. Nothing built elsewhere and nothing by others is signed.

Updates carry a second signature of the project's own. The app checks it and refuses anything else, on Windows and on macOS, today already.

## Privacy

Without an account the app sends nothing to a server of ours. What leaves your computer, and to whom, stands in the [privacy policy](PRIVACY.md), which the installer shows as well.

## Something wrong?

[Tell the owner](SECURITY.md) if a signed file does something it shouldn't. For a release signed by SignPath Foundation you can also write to support@signpath.io.
