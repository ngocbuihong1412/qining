# Deployment

## What the host needs

- **A disk that is kept.** All data is in one SQLite file. On platforms with a temporary disk, attach a volume and point `DATABASE_PATH` to it.
- **WebSocket support.** The proxy must forward WebSocket connections under `/ws/`.
- **One process per database.** Connections and timers live in memory, so do not run several copies of the app on the same file.

## Behind Nginx

```nginx
server {
  server_name qining.example.com;
  client_max_body_size 3m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

Start the app with these variables:

```sh
PUBLIC_URL=https://qining.example.com TRUST_PROXY=true bun run start
```

## Health check

`GET /healthz` returns `ok` while the server is running.

## Back up

Stop the app and copy the database file. To back up while the app is running, use the SQLite command line tool, which includes changes that are not yet in the main file:

```sh
sqlite3 data/qining.db ".backup 'qining-backup.db'"
```

## Upgrade

1. Back up the database.
2. Get the new code with `git pull`, then run `bun install`.
3. Restart the app. The database is upgraded automatically at start.

> Upgrade when no room is running. Connections drop during the restart. Participants reconnect by themselves, and a room with a timer continues from where it was.

## Open registration

Anyone who can reach the address can create a host account. If the app is only for your organization, put it on an internal network or behind a proxy that asks people to log in. Leave `/p/`, `/public/`, `/api/public/` and `/ws/play/` open if participants come from outside.
