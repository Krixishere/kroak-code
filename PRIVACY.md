# Privacy

Kroak Code counts nothing: no analytics, no crash reports. It works without an account, and then your conversations stay on your computer. If you sign in, they are also kept on krixishere.dev, the site of the person who makes the app. You are asked once, at the first start, and can skip it.

| What | Where it is | Who gets it |
| --- | --- | --- |
| Conversations and projects | On your computer | Nobody, until you ask something |
| Their copies, if you sign in | On krixishere.dev, under your account | That site, which runs at Cloudflare. They are sent encrypted and only your sign-in opens them, but the owner of the site could technically read them |
| Who you are, if you sign in | On krixishere.dev and your computer | The same site: your name and picture, which you can change or take away in the app, and the number of the account you chose, such as Google or GitHub. Not your e-mail address, and no access to anything in that account |
| The sign-in to krixishere.dev itself | In your browser | If the page is one by Clerk: that company, which keeps your e-mail address and how you signed in, and looks at the browser for signs of a bot. It never sees your conversations |
| A question, with the files, pictures and earlier messages it needs | | The service of the model you picked |
| What the AI reads on your computer, and what its commands answer | | The same service, if you allowed it |
| Keys and the sign-ins with ChatGPT and krixishere.dev | Encrypted on your computer, the key to them in the Keychain or the Credential Manager | Each only to the service it is from |
| The sign-in with Claude | Where Claude Code keeps it. The app remembers only the address and the plan, to show them | Anthropic, through Claude Code, which also tells the app how much of the plan is used |
| A look for a new version, every four hours | | GitHub, which sees your internet address as with any download. You can switch it off under **Settings, App** |

A few more things leave the computer only because you do something:

- A server or a skill you connect gets what the AI asks it for.
- A project you open can load what its own code asks for, such as a typeface or a picture.
- Dictation uses the speech recognition that the system’s browser engine has, and its maker (Apple or Microsoft) may get your voice for that. The model you picked then tidies the words up.

What a service does with your questions stands in its own rules. We can’t promise privacy for what you write to an AI. An official account or key goes straight to the company that makes the model. Services that sell the models of others, such as OneProvider, TomDaCat AI or OpenRouter, stand in between and can read what goes through them, so use only ones you trust. Services listed under **Added by the community** were added by contributors and looked at by the owner of the project. That isn't a promise about how the service treats your data, so read its rules before you use it.

Signing out leaves the copies on krixishere.dev, so that you find them again. **Settings, Accounts, Delete the copies on krixishere.dev** takes them away and ends the sign-in on every computer. A conversation you delete in the app while you are signed in is deleted there too. Don’t sign in if what you work on mustn’t leave your computer.

To delete everything, delete the copies on krixishere.dev if you have some, sign out and remove your keys under **Settings, Accounts**, clear the conversations under **Settings, Storage**, and uninstall the app.

This describes what the code does. If you find that it does something else, that is a [security report](SECURITY.md).
