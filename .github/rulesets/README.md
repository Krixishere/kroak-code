# Rules for the owner

GitHub keeps these in the settings of the repository, not in its files. To put them in place, open [Settings, Rules, Rulesets](https://github.com/Krixishere/kroak-code/settings/rules) and choose **New ruleset, Import a ruleset** once for each file.

| File | What it does |
| --- | --- |
| `main.json` | A change gets into `main` only as a pull request with the owner's approval, with passed tests (`check`) and the bot's yes (`Kroak bot`). A new commit takes the approval away. The owner may pass it by |
| `history.json` | Nobody deletes `main` or rewrites its history, the owner included |
| `releases.json` | Nobody moves or deletes the tag of a release |

Three switches belong to it:

- [Advanced Security](https://github.com/Krixishere/kroak-code/settings/security_analysis): private vulnerability reporting, Dependabot security updates, secret protection with push protection
- [Actions, General](https://github.com/Krixishere/kroak-code/settings/actions): approval for all external contributors before their workflows run
- The same page: read-only permissions for the token of workflows
