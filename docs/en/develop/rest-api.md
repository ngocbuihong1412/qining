# REST API

Everything a host can do in the app is also available over HTTP.

## Basics

- Send JSON with `Content-Type: application/json`, except when importing an Excel file.
- For host endpoints, send `Authorization: Bearer API_KEY`. Create the key on the **Integration** page. It has full access to your quizzes and rooms, so use it only on a server.
- Error messages are in English. Send `Accept-Language` to get another language.

```sh
curl https://qining.example.com/api/quizzes -H "Authorization: Bearer API_KEY"
```

### Errors

```json
{ "error": { "message": "The question has no text.", "path": ["questions", 1, "text"] } }
```

`path` shows where the problem is in the data you sent. When importing a file, `details` lists each error in the file.

| Status | Meaning |
| --- | --- |
| 401 | Missing or wrong key |
| 404 | Not found, or it belongs to someone else |
| 409 | Not possible in the current state, for example the room is full or has ended |
| 413 | The content is too large |
| 415 | Wrong `Content-Type` |
| 422 | The data is not valid |
| 429 | Too many attempts |

## Account

| Endpoint | Use |
| --- | --- |
| `GET` · `PUT /api/account` | `{"name", "email", "currentPassword"}`. The password is only needed to change the email |
| `PUT /api/account/password` | `{"currentPassword", "newPassword"}` |
| `GET` · `PUT /api/account/settings` | `{"theme": "system"\|"light"\|"dark", "language": "en", "maxParticipants": 50}` |

## Quizzes

| Endpoint | Use |
| --- | --- |
| `GET /api/quizzes` | List |
| `POST /api/quizzes` | Create |
| `POST /api/quizzes/import` | Create quizzes from an Excel file |
| `GET` · `PUT` · `DELETE /api/quizzes/:id` | Read, replace, delete |

```json
{
  "title": "Weekly meeting warm-up",
  "questions": [
    { "type": "single", "text": "Capital of Viet Nam?", "options": [{ "text": "Hue" }, { "text": "Ha Noi", "correct": true }] },
    { "type": "multiple", "text": "Which are even?", "options": [{ "text": "2", "correct": true }, { "text": "3" }, { "text": "4", "correct": true }] },
    { "type": "open", "text": "What do you expect today?", "sampleAnswer": "" }
  ]
}
```

### Import an Excel file

Send the file itself as the request body:

```sh
curl https://qining.example.com/api/quizzes/import \
  -H "Authorization: Bearer API_KEY" \
  -H "Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" \
  --data-binary @questions.xlsx
```

The answer lists the new quizzes: `{"quizzes": [{"id", "title", "questionCount"}]}`. The layout of the file is described in [Importing from Excel](../use/excel.md).

## Rooms

| Endpoint | Use |
| --- | --- |
| `POST /api/quizzes/:id/rooms` | Open a room. The answer includes `joinUrl` |
| `GET /api/rooms` | List |
| `GET` · `DELETE /api/rooms/:id` | Read, delete |
| `POST /api/rooms/:id/advance` | Move to the next step |
| `POST /api/rooms/:id/end` | End the room |
| `GET /api/rooms/:id/results` | Results of closed questions |
| `GET /api/rooms/:id/results.csv` | The same as CSV |

All fields are optional when opening a room:

| Field | Default | Values |
| --- | --- | --- |
| `tracking` | `anonymous` | `anonymous`, `identified` |
| `advance` | `manual` | `manual`, `auto` |
| `seconds` | `60` | 5 to 600 |
| `showAnswers` | `false` | `true`, `false` |
| `maxParticipants` | from your settings | 1 to 1000 |

`advance` and `end` need `{"version": n}`, with the `version` you last read from the room. If the room has moved on since then, the answer is 409.

## Public endpoints

Use these to build your own participant screen. They need no API key.

| Endpoint | Use |
| --- | --- |
| `GET /api/public/rooms/:code` | Room information |
| `POST /api/public/rooms/:code/participants` | Join with `{"name", "role"}`. Returns a `token`. At most 300 people per minute from one network address |
| `GET /api/public/rooms/:code/state` | Current question. After the room ends, also `score` and `results` |
| `POST /api/public/rooms/:code/answers` | `{"questionId", "choices": ["A"]}` or `{"questionId", "text"}` |

Send the token as `Authorization: Bearer TOKEN` for `state` and `answers`.
