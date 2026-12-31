# Contributing to Qining

Thank you for helping. Bug reports, ideas, translations and code are all useful.

## Report a bug or suggest an idea

[Open an issue](https://github.com/ngocbuihong1412/qining/issues/new/choose). For a bug, include the steps that cause it, what you expected, and what happened instead.

Do not report security problems in an issue. See [SECURITY.md](SECURITY.md).

## Before you write code

- For anything larger than a small fix, open an issue first, so we can agree on the approach.
- Qining is source-available under [FSL-1.1-MIT](LICENSE), and its code may also be used in a commercial edition. Before your first pull request can be merged, you will be asked to accept a contributor license agreement that allows this. You keep the copyright to your work.

## Set up

You need [Bun](https://bun.sh) 1.3 or newer.

```sh
bun install
bun run dev
```

The [architecture page](docs/en/develop/architecture.md) explains how the code is organized.

## Before you open a pull request

```sh
bun run typecheck
bun test
```

- Add a test for every bug fix and every new behavior.
- Text shown to users belongs in `locales/`, in all six languages. See [Translations and docs](docs/en/develop/translations.md).
- If the app works differently, update the docs in `docs/en/` and `docs/vi/`.
- Never edit a database migration that has been released. Add a new one.
- Add a line to `CHANGELOG.md` if users will notice the change.

## Publish a release

For maintainers:

1. Set the version in `package.json`, and add a section with the same number to `CHANGELOG.md`.
2. Merge to `main`, then push a tag such as `v1.1.0`.

GitHub Actions runs the tests, publishes the image and creates the release from the changelog.
