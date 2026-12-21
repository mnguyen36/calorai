# Notes for Claude

- Before changing `index.html` (the food diary), read `DESIGN.md`. Then run
  `node scripts/check_ui.js` and fix everything it reports before you commit.
- Logging food only changes `data/food-log.json`, through `scripts/log_food.py`. Those
  commits don't need the UI check.
