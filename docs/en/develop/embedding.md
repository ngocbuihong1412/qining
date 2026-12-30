# Embedding

Show a room inside an internal page, such as an intranet or a learning system.

## 1. Allow the site

Browsers only show the room in an iframe if the server allows that site. Add its address to `EMBED_ORIGINS`, then restart the app:

```sh
EMBED_ORIGINS=https://intranet.example.com,https://learn.example.com
```

## 2. Add the iframe

```html
<iframe src="https://qining.example.com/p/ROOM_CODE?lang=en" width="100%" height="640"></iframe>
```

Replace `ROOM_CODE` with the code of the room. `lang` is optional. Without it, the room uses the language of its host.

Only participant pages can be embedded. Admin pages never can.

## Open rooms from your own system

1. Create an API key on the **Integration** page and keep it on your server.
2. Create a quiz with `POST /api/quizzes`, or use an existing one.
3. Open a room with `POST /api/quizzes/:id/rooms`, and put the `code` it returns in the iframe.
4. After the room ends, read the results from `GET /api/rooms/:id/results`.

See the [REST API](rest-api.md) for details.

## Browser storage

Some browsers block storage inside an iframe. The room still works, but a participant who reloads the page has to join again and takes another place in the room.
