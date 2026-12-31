# Deployment

## Choose how to run it

| | Docker | Bun |
| --- | --- | --- |
| Good for | A server you want to set up once | Changing the code, or a server that already has Bun |
| You install | Docker | Bun and Git |
| Restarts after a crash or reboot | Yes, already set up | Needs a service manager such as systemd |
| Guide | [Docker](docker.md) | [Installation](installation.md) |

The rest of this page applies to both, except where it says otherwise.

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

With Docker, put `PUBLIC_URL`, `TRUST_PROXY` and `QINING_PORT` in `.env`, as shown in [Docker](docker.md#settings). With Bun, start the app with these variables:

```sh
PUBLIC_URL=https://qining.example.com TRUST_PROXY=true bun run start
```

## Health check

`GET /healthz` returns `ok` while the server is running.

## Back up

This saves a complete copy, even while the app is running:

```sh
bun run backup qining-backup.db
```

Without a file name, the copy goes next to the database, with the date and time in its name. Do not copy `qining.db` by hand while the app is running, because recent changes may still be in another file. For Docker, see [Back up](docker.md#back-up).

To restore, stop the app, delete `qining.db-wal` and `qining.db-shm` if they exist, and put the copy in place of `qining.db`.

## Upgrade

For Docker, see [Upgrade](docker.md#upgrade). With Bun:

1. Back up the database.
2. Get the new code with `git pull`, then run `bun install`.
3. Restart the app. The database is upgraded automatically at start.

> Upgrade when no room is running. Connections drop during the restart. Participants reconnect by themselves, and a room with a timer continues from where it was.

## Open registration

Anyone who can reach the address can create a host account. If the app is only for your organization, [close registration](configuration.md#close-registration) once the hosts have their accounts. You can also put it on an internal network or behind a proxy that asks people to log in. Leave `/p/`, `/public/`, `/api/public/` and `/ws/play/` open if participants come from outside.
