# Translations and docs

## Change the text of the app

All text is in `locales/`, one JSON file per language. English is the main language: a missing text in another file is shown in English.

- In a template: `{{t "room.limit"}}`, or with a value `{{t "common.question_n" n=3}}`
- In server code: `t(lang, 'room.limit')`
- In browser code: `t('saved')`, for keys that start with `js.`

Keep the names in braces, such as `{n}`, unchanged. The tests check that every language has the same keys and the same names in braces.

For errors, throw `AppError` with a key instead of a sentence. The text is chosen when the answer is sent.

## Add a language

1. Copy `locales/en.json` to a new file named after the language code, and translate it.
2. Add the code to `LANGS` and its name to `NAMES` in `src/i18n.ts`. For a right-to-left language, also update `direction`.
3. Add examples and hints for the language in `scripts/build-templates.py`, then build the Excel templates:

```sh
pip install openpyxl
python3 scripts/build-templates.py
```

Run the script again whenever you change a key that starts with `excel.`.

> For layouts in both directions, use CSS properties such as `margin-inline-start` instead of `margin-left`, and add `dir="auto"` to text written by users.

## Edit these docs

The docs are Markdown files in `docs/`, one folder per language, arranged like a GitBook:

- `SUMMARY.md` is the menu on the left. A `##` heading starts a group.
- `README.md` is the first page, at `/docs`.
- Link to other pages by file, such as `[Results](../use/results.md)`. The links then work in the app and on GitHub.

To add a page, create the file in `docs/en/` and list it in `docs/en/SUMMARY.md`. To translate it, create a file with the same path in the folder of the other language, and add its title to `SUMMARY.md` there. Pages without a translation are shown in English.

Docs are read when the server starts, so restart it to see your changes.
