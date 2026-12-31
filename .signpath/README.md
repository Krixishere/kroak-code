# Signing with SignPath

For the owner. What the project promises about signing stands in [CODE_SIGNING.md](../CODE_SIGNING.md).

## Before applying

SignPath's [conditions](https://signpath.org/terms) and where the project stands:

| Condition | |
| --- | --- |
| An open source licence, and nothing in it that isn't open source | MIT. `npm run licences` checks every package, also on each pull request |
| Released already, in the form that is to be signed | The installer under Releases, from version 0.1.2 on |
| Described on its download page | [README](../README.md) |
| Two-factor sign-in on GitHub and on SignPath | **To be switched on by the owner** |
| A code signing policy with the roles | [CODE_SIGNING.md](../CODE_SIGNING.md), linked from the README and from each release |
| A privacy policy, shown while installing, and a way to switch things off | [PRIVACY.md](../PRIVACY.md), shown by the installer. The look for updates is switched off under Settings, App |
| A way to uninstall | The installer adds one to the apps of Windows |
| Product name and version set and enforced | `app.xml`, `installer.xml` |
| A reputation that can be checked | **For SignPath to judge.** They turn down programs that nobody knows yet, so stars, users and mentions elsewhere come first |

## Once SignPath says yes

1. Install their GitHub app for this repository, and add the trusted build system GitHub.com to the project.
2. In SignPath, call the project `kroak-code`. Add two artifact configurations, `app` and `installer`, with the text of `app.xml` and `installer.xml`. The signing policy is `release-signing`.
3. Add a pipeline policy that points at `policy.yml`.
4. In the settings of this repository, under Secrets and variables, Actions, add the variable `SIGNPATH_ORGANIZATION_ID` and the secret `SIGNPATH_API_TOKEN`.

From then on a new version asks twice for a signature, first for the program and a few minutes later for the installer around it. Approve both in SignPath, each within two and a half hours. If one is refused or runs out of time, nothing is published.

To try the way without SignPath, run the workflow **Release** by hand with **trial**. It signs with a certificate of its own that nobody trusts, and publishes nothing.
