# Changelog

This project follows [Semantic Versioning](https://semver.org). A major version means that the REST API changed in a way that can break integrations, or that an upgrade needs manual steps.

## 1.0.0

The first public release.

- Write quizzes with single choice, multiple choice and open questions, or import them from Excel.
- Run live rooms, anonymous or identified, by hand or with a timer.
- See results as they arrive, and download them as CSV.
- Use the app in English, Vietnamese, French, Japanese, Chinese and Arabic, with light and dark themes.
- Connect other systems through the REST API, or embed a room in another site.
- Run it with Bun or Docker, and back up with `bun run backup`.
- Stop new host accounts from being created with `ALLOW_REGISTRATION=false`.
- One network address can add at most 300 participants per minute to a room.
