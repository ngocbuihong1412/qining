# Configuration

The server reads its configuration from environment variables. Every variable is optional.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port for HTTP and WebSocket |
| `DATABASE_PATH` | `data/qining.db` | SQLite file |
| `PUBLIC_URL` | taken from the request | Public address, for example `https://qining.example.com` |
| `EMBED_ORIGINS` | empty | Sites allowed to embed a room in an iframe, separated by commas |
| `TRUST_PROXY` | `false` | Set to `true` if your proxy writes `X-Forwarded-For` |
| `ALLOW_REGISTRATION` | `true` | Set to `false` to stop new host accounts from being created |
| `REVEAL_SECONDS` | `10` | How long the answer stays on screen before the next question, in automatic rooms that show answers |

Bun also reads a `.env` file in the project folder:

```sh
PORT=8080
DATABASE_PATH=/var/lib/qining/qining.db
PUBLIC_URL=https://qining.example.com
```

## When PUBLIC_URL is needed

Set it when the app runs behind an HTTPS reverse proxy. Join links and the security of the login cookie depend on it.

## When TRUST_PROXY is needed

Login attempts, and people joining a room, are limited per network address. Behind a proxy, every visitor appears to have the proxy's address until you turn this on. Leave it off when the app is reached directly, because visitors could then fake their address.

## Close registration

Create the accounts you need first, then set `ALLOW_REGISTRATION=false` and restart the app. Existing hosts can still log in, and participants can still join rooms. To add a host later, turn it on again for a moment.

## Settings that belong to each host

Appearance, language and the default participant limit are not server configuration. Each host changes them in the app. See [Settings and languages](../use/settings.md).
