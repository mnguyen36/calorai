# 🥑 CalorAI

A simple calorie tracker that runs entirely in your browser. No account, no server —
every entry is written to your browser's `localStorage` and never leaves your device.
Look up real nutrition data from a food database that ships with the page, or type the
calories in yourself.

**Food diary (home page):** https://mnguyen36.github.io/calorai/  
**Tracker app:** https://mnguyen36.github.io/calorai/tracker.html

## Food diary (`index.html`)

A read-only page that shows what I've eaten, straight from `data/food-log.json` in this
repo. I tell Claude what I ate, Claude adds the entries and commits the file, and the
page picks them up on the next deploy.

- **Day / Week / Month** zoom levels with previous/next, and a link for every view
  (`#/day/2026-12-16`, `#/week/2026-12-14`, `#/month/2026-12`).
- **All / Food / Drinks** filter that scopes every number on the page (adds `/food` or
  `/drink` to the link), plus a *Food vs drinks* breakdown.
- Week chart against the goal, a month calendar shaded by calories, per-day and per-week
  tables, and the biggest calorie contributors. Click any day to drill into it.
- Each item expands to its nutrients and the evidence behind its numbers.

```json
{
  "goal": 2000,
  "netGoal": 0,
  "proteinGoal": 150,
  "entries": [
    {
      "date": "2026-12-16", "meal": "breakfast", "category": "drink",
      "food": "FUZE Tea Peach", "amount": "1 bottle (400 ml)", "calories": 116,
      "protein": 0, "carbs": 28, "sugar": 28, "fat": 0, "satFat": 0, "salt": 0.12,
      "note": "Read from the bottle's label.",
      "sources": [
        { "label": "Bottle nutrition label (photo)",
          "url": "data/evidence/2026-12-16-fuze-tea-label.jpg",
          "detail": "Per 400 ml: 116 kcal" }
      ]
    }
  ]
}
```

`netGoal` sets the goal as net calories (eaten − burned). Each day's target is what it
burned plus `netGoal`; until a day's whole burn is in (a reading taken after 11 pm), the
average of the 7 nearest whole-day readings stands in, marked ≈. Without `netGoal`, or
with no burn readings yet, `goal` is a fixed daily target.

`date` (YYYY-MM-DD), `food` and `calories` are required. `meal` defaults to `snack` and
`category` (`food` or `drink`) to `food`. Nutrients are grams and optional: `protein`,
`carbs`, `sugar`, `fiber`, `fat`, `satFat`, `salt`; each total counts only the entries
that record it. `sources` are links (web pages, or photos under `data/evidence/`) shown
as the item's evidence; an item without one is marked as an estimate. Malformed entries
are skipped rather than breaking the page. The page needs to be served (GitHub Pages or
`python3 -m http.server`), because browsers won't let a page opened from disk read the
JSON file.

### Activity

The log can also hold a day's activity from a fitness tracker (an `activity` list next
to `entries`): calories burned, steps, distance, Move Minutes and Heart Points. The day
view then shows calories burned and *eaten − burned*, and the week and month views
show averages. A tracker's "calories burned" includes resting energy, so today's figure
keeps rising until midnight. Record a reading with
`scripts/log_food.py activity --burned 2349 --steps 8169 --mi 3.23 --move-min 112 --heart-pts 3 --photo screenshot.png`;
a later reading from the same tracker on the same day replaces it.

### Adding entries from the command line

`scripts/log_food.py` writes entries without hand-editing the JSON (Python 3.9+, standard
library only):

```bash
scripts/log_food.py add "FUZE Tea Peach" 116 --drink --amount "1 bottle (400 ml)" \
    --carbs 28 --sugar 28 --salt 0.12 --photo ~/label.jpg --push
scripts/log_food.py add "Apple" 95 --meal snack --fiber 4.4 \
    --source "USDA|https://fdc.nal.usda.gov/|1 medium, 182 g"
scripts/log_food.py list [YYYY-MM-DD]     # a day's entries, numbered, with totals
scripts/log_food.py remove 3 --push       # remove entry #3 as numbered by list
```

**Leave out the calories and the script looks the food up**, with no AI model and no
API key: first the 186 common foods in `js/foods.js` (rounded USDA values, calories only),
then [Open Food Facts](https://world.openfoodfacts.org) for packaged and branded products
with full nutrients. It prints the matches it found, marks the one it used, scales it to
a portion, and cites it as the entry's source:

```bash
scripts/log_food.py add "banana"                        # built-in: 1 medium (118 g), 105 kcal
scripts/log_food.py add "FUZE Tea Peach" --drink        # Open Food Facts, whole bottle
scripts/log_food.py add "skyr" --grams 150              # scale to what you ate
scripts/log_food.py add "skyr" --pick 3                 # use the 3rd match listed
scripts/log_food.py add "Cola" --barcode 5449000000996  # exact product
scripts/log_food.py lookup "skyr"                       # just show the matches
```

`--url` is a simple site reader: it fetches one page (or reads a local HTML file) and
pulls the values out of schema.org nutrition data or a nutrition table in the text,
German or English labels. It prints every number column it finds; `--column 2` picks
the per-portion column of a "per 100 g | per portion" table, and `--per100` scales a
per-100 column by `--grams`. Sites that refuse automated requests (McDonald's does)
can't be read this way.

Database entries are only as good as whoever typed them in: Open Food Facts' FUZE Tea
Peach is 19 kcal/100 ml where the German bottle's label says 29, so a label photo or a
page you trust beats a name search. Entries whose numbers can't add up are skipped, a
weak name match prints a warning, and calories or nutrients given on the command line
always win over looked-up ones.

The date defaults to today and the meal to the time of day, both in `CALORAI_TZ`
(default `Europe/Berlin`). `--photo` copies an image into `data/evidence/` and cites it.
Every add or remove on `data/food-log.json` is committed and pushed to the current
branch and the repository's default branch (`--no-push` skips it for one run); the push
is refused if either branch has commits the checkout lacks. `--dry-run` prints
the entry without saving. `scripts/test_log_food.py` replays the entries logged so far
through the script and checks they come out identical to `data/food-log.json`, then
tests the lookups (Open Food Facts only when it's reachable).

This is separate from the tracker app below (`tracker.html`), whose log lives in browser storage.

### Design rules and the UI check

`DESIGN.md` lists the layout rules for the diary: one name per component, chart bars that
never overlap, labels that never collide, phone-first tap targets, light and dark mode.
`node scripts/check_ui.js` checks them in a headless browser at phone and desktop sizes
(it needs Playwright: `npm i --no-save playwright`). CI runs it on every push that changes
the page (`.github/workflows/ui-check.yml`).

## Features

- **Food lookup.** Start typing and pick from 186 common foods with real per-100 g energy
  values; choose a portion ("1 medium", "1 cup", "100 g") and a quantity, and the calories
  are worked out for you.
- **Manual override.** No match, or you disagree with the number? Type the calories in and
  yours wins — a *reset* link puts the calculated figure back.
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
      "name": "Oatmeal, cooked",
      "calories": 166,
      "meal": "breakfast",
      "serving": "1 cup (234 g)",
      "source": "db",
      "createdAt": 1757116800000
    }
  ]
}
```

`serving` and `source` are optional — entries typed in by hand carry `"source": "manual"`
and no serving, and entries logged before lookup existed have neither.

Because it's one key, **Export JSON** in Settings is a straight dump of that object and
**Import JSON** replaces it. Anything read back in is validated field by field, so a
hand-edited or corrupted file can't put the app into a broken state — bad entries are
dropped rather than rendered.

Note that local storage is per-browser and per-device: your phone and your laptop keep
separate logs, and clearing site data erases the log. Export if you care about keeping it.

## Where the food data comes from

Two sources, and the app prefers the one that needs no network:

**The offline database** (`js/foods.js`) holds 186 everyday foods — produce, grains, meat
and fish, dairy, nuts, staples, takeaway and drinks. Each carries an energy figure per
100 g (rounded USDA FoodData Central values for the state named in the entry, raw or
cooked) plus a few realistic portions, because people log "1 medium apple", not "182
grams of apple". It ships inside the page, so lookups are instant, work offline, need no
API key, and send nothing anywhere.

**Open Food Facts** covers the branded and packaged products a generic list can't — but
only when you press *Search Open Food Facts* in the dropdown. That is the only request
this app ever makes, it carries just your search term, and nothing about your log is
included. If it fails or finds nothing, the offline matches stay put and you can still
type the calories in.

Every lookup only ever *suggests* a number. The calories field is always editable, and
whatever it says at the moment you press Add is what gets stored.

> The Open Food Facts integration is written against their documented v2 search endpoint
> (falling back to the legacy `cgi/search.pl`), and its success, failure, timeout and
> empty-result paths are covered by tests against mocked responses. It has not been
> exercised against the live service.


## Deployment

Pushing to the default branch runs `.github/workflows/deploy.yml`, which uploads the
repository root as a Pages artifact and deploys it. There is no build step — the site is
plain HTML, CSS and JavaScript, so what's in the repo is what ships. Pushes to other
branches skip the deploy, since only the default branch may publish. GitHub sometimes
hasn't listed the uploaded site yet when the deploy step asks for it, so a failed
first deploy waits 30 seconds and tries again.

**One-time setup:** open **Settings → Pages → Build and deployment** and set **Source**
to **GitHub Actions**. Pages cannot be switched on from inside a workflow — the built-in
`GITHUB_TOKEN` is refused with `Resource not accessible by integration` — so the first
deploy fails at the *Configure Pages* step until that toggle is flipped. Afterwards,
re-run the workflow from the Actions tab and every later push deploys on its own.

## Running locally

Open `tracker.html` directly, or serve the folder to get a normal origin for `localStorage`:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project layout

```
index.html        food diary: renders data/food-log.json
data/food-log.json  the committed food log
DESIGN.md         layout rules for index.html; scripts/check_ui.js checks them
tracker.html      tracker app markup and the settings dialog
css/styles.css    theme tokens, layout, responsive rules
js/foods.js       the offline food database and its search
js/storage.js     localStorage persistence, validation, import/export
js/app.js         rendering and interaction
.github/workflows/deploy.yml   GitHub Pages deployment
.github/workflows/ui-check.yml runs scripts/check_ui.js when the page changes
```

`storage.js` owns all persistence and never touches the DOM; `app.js` owns all rendering
and reads through `Store`. Adding a field (protein, notes, a weight log) means extending
the entry shape in `sanitizeEntry` and rendering it in `app.js`.
