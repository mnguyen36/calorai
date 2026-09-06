# 🥑 CalorAI

A simple calorie tracker that runs entirely in your browser. No account, no server,
no network calls — every entry is written to your browser's `localStorage` and never
leaves your device.

**Live:** https://mnguyen36.github.io/calorai/

## Features

- **Daily log** grouped into breakfast, lunch, dinner and snacks, with a per-meal subtotal.
- **Progress ring** against a calorie goal you set, switching to an "over" state past the goal.
- **Day navigation** — arrows, a date picker, or `←` / `→` / `t` on the keyboard. Future days are blocked.
- **Quick add** chips for the foods you log most often, so repeat meals are one click.
- **Undo** on every deletion.
- **Last 7 days** bar chart with a logged-day average; click a bar to jump to that day.
- **Light / dark / auto** theme, remembered between visits.
- **Export & import** your data as JSON, and an erase-everything button.
- Works offline once loaded, and degrades gracefully (with a warning) when a browser blocks storage.

## How it's stored

Everything lives under a single `localStorage` key, `calorai.v1`:

```json
{
  "version": 1,
  "goal": 2000,
  "theme": "auto",
  "entries": [
    {
      "id": "8f2c…",
      "date": "2026-09-06",
      "name": "Oatmeal with berries",
      "calories": 320,
      "meal": "breakfast",
      "createdAt": 1757116800000
    }
  ]
}
```

Because it's one key, **Export JSON** in Settings is a straight dump of that object and
**Import JSON** replaces it. Anything read back in is validated field by field, so a
hand-edited or corrupted file can't put the app into a broken state — bad entries are
dropped rather than rendered.

Note that local storage is per-browser and per-device: your phone and your laptop keep
separate logs, and clearing site data erases the log. Export if you care about keeping it.

## Deployment

Pushing to the default branch runs `.github/workflows/deploy.yml`, which uploads the
repository root as a Pages artifact and deploys it. There is no build step — the site is
plain HTML, CSS and JavaScript, so what's in the repo is what ships.

**One-time setup:** open **Settings → Pages → Build and deployment** and set **Source**
to **GitHub Actions**. Pages cannot be switched on from inside a workflow — the built-in
`GITHUB_TOKEN` is refused with `Resource not accessible by integration` — so the first
deploy fails at the *Configure Pages* step until that toggle is flipped. Afterwards,
re-run the workflow from the Actions tab and every later push deploys on its own.

## Running locally

Open `index.html` directly, or serve the folder to get a normal origin for `localStorage`:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project layout

```
index.html        markup and the settings dialog
css/styles.css    theme tokens, layout, responsive rules
js/storage.js     localStorage persistence, validation, import/export
js/app.js         rendering and interaction
.github/workflows/deploy.yml   GitHub Pages deployment
```

`storage.js` owns all persistence and never touches the DOM; `app.js` owns all rendering
and reads through `Store`. Adding a field (protein, notes, a weight log) means extending
the entry shape in `sanitizeEntry` and rendering it in `app.js`.
