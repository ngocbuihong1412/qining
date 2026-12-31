<div align="center">

# Qining.

**Ask a question. Watch the whole room answer.**

Live quizzes for meetings and classrooms, on your own server.
No participant accounts. No app to install.

[Quick start](#quick-start) · [Features](#features) · [Docs](docs/en/README.md)

**English** · [Tiếng Việt](README.vi.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [简体中文](README.zh.md) · [العربية](README.ar.md)

<img src="docs/images/hero-en-light.webp" width="49%" alt="The host screen during a question, next to a participant's phone (light theme)">
<img src="docs/images/hero-en-dark.webp" width="49%" alt="The host screen during a question, next to a participant's phone (dark theme)">

</div>

## Why Qining?

"Any questions?" Silence. Everyone has been there.

Qining gives everyone in the room a way to answer. You share a link or a six-character code, people type their name and role, and answers appear on your screen as they arrive.

It is also easy to run: **one process, one SQLite file, no build step.** Your questions and results stay on your server.

## Quick start

**With Docker**

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

**With [Bun](https://bun.sh)** 1.3 or newer

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

Open <http://localhost:3000>, create a host account, and write your first question.

**Joining from a phone?** Phones cannot open `localhost`. Start Qining with your computer's network address instead. With Docker, put `PUBLIC_URL` in a `.env` file. With Bun:

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

Ready for the internet? See [Deployment](docs/en/start/deployment.md).

## How it works

1. **Write** a quiz in the editor, or import one from Excel.
2. **Open a room** and share the link or code.
3. **Run it live.** Move on when you are ready, or let the timer do it.
4. **Review** the results, then download them as CSV.

## Features

| | |
| --- | --- |
| **Three question types** | Single choice, multiple choice and open answers |
| **Anonymous or identified** | Choose for each room. In anonymous rooms, the database does not store who gave which answer |
| **Your pace** | Move on by hand, or set a timer from 5 to 600 seconds |
| **Live results** | See answers arrive while the question is still open |
| **Excel import** | Fill in a template and create several quizzes at once |
| **Six languages** | English, Vietnamese, French, Japanese, Chinese and Arabic, including right-to-left layout |
| **Light and dark** | Follows the device, or your own choice |
| **Fits your tools** | REST API, and rooms you can embed in an intranet or learning system |

## Documentation

The docs are also built into the app, at `/docs`.

| I want to… | Read |
| --- | --- |
| Install and configure | [Docker](docs/en/start/docker.md) · [Bun](docs/en/start/installation.md) · [Configuration](docs/en/start/configuration.md) |
| Put it online, back up, upgrade | [Deployment](docs/en/start/deployment.md) |
| Write quizzes and run rooms | [Quizzes](docs/en/use/quizzes.md) · [Excel](docs/en/use/excel.md) · [Rooms](docs/en/use/rooms.md) · [Results](docs/en/use/results.md) |
| Connect another system | [REST API](docs/en/develop/rest-api.md) · [Embedding](docs/en/develop/embedding.md) |
| Understand the code | [Architecture](docs/en/develop/architecture.md) |

## Development

```sh
bun run dev        # restarts when source files change
bun test
bun run typecheck
```

Built with TypeScript, [Hono](https://hono.dev), [Kysely](https://kysely.dev), SQLite and Handlebars. The browser code is plain JavaScript.

## Contributing

Bug reports, ideas and translations are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request. To add a language, follow the [translation guide](docs/en/develop/translations.md).

Found a security problem? Please report it privately, as described in [SECURITY.md](SECURITY.md).

## License

Qining is source-available under [FSL-1.1-MIT](LICENSE).

- **You can** use it for free, including inside your company, and change it to suit you.
- **You cannot** sell it, or offer it as a product or service that competes with Qining.
- **Two years** after each version is released, that version becomes available under the MIT license.

This is a summary. The [LICENSE](LICENSE) file is what applies.

The Be Vietnam Pro font is licensed under the [SIL Open Font License](public/fonts/OFL.txt).
