# Models

Each `.json` file here is a service whose models Kroak Code can use with a key of your own. To add a service or a model, add or change a file and open a pull request. No other code is needed.

The service has to speak the API that OpenAI made common: `POST <api>/chat/completions` with streaming, and a key sent as `Authorization: Bearer`.

```json
{
  "name": "Example AI",
  "about": "One sentence on whose models these are and who pays.",
  "keys": "https://example.com/keys",
  "api": "https://api.example.com/v1",
  "models": [
    { "id": "example-large", "name": "Example Large", "maker": "Example", "sees": true, "thinks": true, "usd": { "in": 1.5, "out": 6 } }
  ]
}
```

| Field | What it is |
| --- | --- |
| file name | The short name of the service: small letters, digits and `-` |
| `name` | How it is called in the app |
| `about` | One sentence under the name |
| `keys` | The page where a person makes a key |
| `api` | The address in front of `/chat/completions`. The key goes to this host and nowhere else |
| `check` | Optional. A path that answers only to a valid key, asked once when the key is entered. Without it `/models` is asked |
| `models[].id` | What the service calls the model |
| `models[].name`, `maker` | How the app shows it, and who made it |
| `models[].about` | Optional. One short sentence |
| `models[].sees` | Optional. It can read pictures |
| `models[].thinks` | Optional. It takes `reasoning_effort` |
| `models[].usd` | Optional. Dollars for a million tokens, read (`in`) and written (`out`) |

If the service has a list at `/models`, the app shows only the models that are on it, so one that was switched off disappears by itself.

Check a file before you send it:

```bash
npm run models
```

In the pull request, say where the ids and prices are written down, and that you tried the model with a key. Never put a key into a file, a picture or a comment.
