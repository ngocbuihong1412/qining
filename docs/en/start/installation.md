# Installation

Qining is one process with one SQLite file. There is no separate database server and no build step.

This page runs it with Bun. To run it in a container instead, see [Docker](docker.md).

## Requirements

- [Bun](https://bun.sh) 1.3 or newer
- Git, to download the source code

## Install and run

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

Open `http://localhost:3000`. The tables are created automatically on the first run, in `data/qining.db`.

## Commands

| Command | Use |
| --- | --- |
| `bun run start` | Run the app |
| `bun run dev` | Run while developing, restarts when source files change |
| `bun test` | Run the tests |
| `bun run backup` | Save a copy of the database |
| `bun run typecheck` | Check the TypeScript types |

## Let people on the same network join

Phones cannot open `localhost`. Find the address of your computer on the network, for example `192.168.1.20`, and start the app with it:

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

Open the app at that address too, so the join links are right. To let people join over the internet, see [Deployment](deployment.md).
