# Docker

Docker runs Qining without installing Bun. The data stays in a volume, separate from the app.

## Requirements

- [Docker](https://docs.docker.com/get-started/get-docker/) with Docker Compose
- Git, to download the source code

## Start

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

Open `http://localhost:3000`. The first start takes longer, because it builds the image. After that, the app starts again by itself when Docker or the computer restarts.

| Command | Use |
| --- | --- |
| `docker compose ps` | Check that the app is running and healthy |
| `docker compose logs -f` | Follow the log |
| `docker compose down` | Stop. The data is kept |

> `docker compose down -v` also deletes the volume, with every account, quiz and result in it.

## Settings

Create a `.env` file next to `compose.yaml`:

```sh
PUBLIC_URL=https://qining.example.com
TRUST_PROXY=true
QINING_PORT=127.0.0.1:3000
```

Then run `docker compose up -d` again to apply it.

`QINING_PORT` is the port on your computer. With `127.0.0.1:` in front, only the same machine can reach it, which is what you want behind a reverse proxy. The other variables are described in [Configuration](configuration.md). `PORT` and `DATABASE_PATH` are fixed inside the container.

To let phones on the same network join, set only `PUBLIC_URL`, for example `PUBLIC_URL=http://192.168.1.20:3000`.

## Use a published image

Each release is also published as an image, for Intel/AMD and ARM machines. You do not need the source code for this:

```sh
docker run -d --name qining --restart unless-stopped \
  -p 3000:3000 -v qining-data:/app/data \
  -e PUBLIC_URL=https://qining.example.com \
  ghcr.io/ngocbuihong1412/qining:1
```

The tag `1` follows every 1.x release. Use a full version such as `1.0.0` to stay on exactly that one.

## Back up

This works while the app is running. The first command saves a copy in the volume, and the second one copies it to your computer:

```sh
docker compose exec qining bun run backup data/backup.db
docker compose cp qining:/app/data/backup.db .
```

A backup never replaces an existing file, so use a new name each time.

## Upgrade

[Back up](#back-up) first, then:

```sh
git pull
docker compose up -d --build
```

The database is upgraded automatically at start. Upgrade when no room is running.
