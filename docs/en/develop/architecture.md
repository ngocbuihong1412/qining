# Architecture

Qining is a single server-rendered project: TypeScript on Bun, Hono for HTTP and WebSocket, SQLite through Kysely, and Handlebars for HTML. The browser code is plain JavaScript modules, so there is no build step.

## Folders

```
src/server.ts      starts HTTP and WebSocket
src/app.ts         routes, security headers, error handling
src/rooms.ts       rooms: state, timers, answers, statistics
src/live.ts        pushes server-rendered HTML over WebSocket
src/quizzes.ts     quizzes
src/excel.ts       reads .xlsx files into quizzes
src/auth.ts        accounts, sessions, API keys, settings
src/i18n.ts        languages and messages
src/docs.ts        turns docs/ into pages
src/db.ts          tables and migrations
src/routes/        pages, REST API, WebSocket, docs
views/             Handlebars templates
public/            CSS, browser JavaScript, Excel templates
locales/           one JSON file per language
docs/              these docs, one folder per language
scripts/           backs up the database, builds the Excel templates
tests/             tests
```

## How a room stays live

1. The host or a timer moves the room to the next step. `rooms.ts` writes the new state to SQLite.
2. `live.ts` renders the matching template for each connection, in that person's language.
3. The browser replaces the content of the page with the HTML it receives.

The live updates use the same templates as the first page load.

Each change increases the `version` of the room. A command must name the version it was based on, so two identical commands cannot skip a question.

## Database changes

Add a new migration at the end of `migrations` in `src/db.ts`. It runs automatically at the next start. Never edit a migration that has been released, and give new columns a default that keeps existing data working as before.

## Tests

`bun test` starts a real server on a free port with a temporary database, and calls it over HTTP and WebSocket. Run `bun run typecheck` as well before you send a change.

GitHub Actions runs both on every pull request, then starts the Docker image to check that it works. A `v*` tag publishes a release and its image.
