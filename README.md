# ListenLater!

A mobile-first checklist of 566 albums. Tap a cover to open the album in Apple Music, and tap the circle once you've listened to it.

- Plain HTML, CSS and JavaScript, with no build step.
- Checkmarks are stored in the browser's `localStorage`, on one device only. Use **Backup** on the page to export them or import them on another device.
- `albums.json` holds the album list. `img/` holds the cover sheets (6 across by 3 down).

To run it locally, serve this folder with any static web server. Opening `index.html` straight from disk won't work, because the page fetches `albums.json`.
