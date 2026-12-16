#!/usr/bin/env python3
"""Check that log_food.py reproduces the entries already in data/food-log.json.

Each REPLAY below is the command that logs one real entry. The test runs them
against an empty temporary log and compares every field (order aside) with the
real file, then exercises list, remove, --dry-run and input validation.
Touches nothing in the repo. Run: python3 scripts/test_log_food.py
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "log_food.py"
REAL = HERE.parent / "data" / "food-log.json"

REPLAY = [
    # 1. "I just had a chickenburger from Germany"
    ["add", "Chickenburger (McDonald's Germany)", "293", "--date", "2026-12-16", "--meal", "breakfast",
     "--amount", "1 burger (127 g)",
     "--protein", "11", "--carbs", "34", "--sugar", "11", "--fiber", "2.3",
     "--fat", "8.7", "--sat-fat", "1.7", "--salt", "1.5",
     "--note", "Calories, protein, carbs and fat: 127 g portion per FatSecret and NutriScan. Sugar: CalorieOrder, "
               "same portion. Saturated fat, fiber and salt: Yazio, whose listing is 324 kcal, so those may be a "
               "little high for this portion. All read from web search summaries; McDonald's own page blocks this "
               "environment.",
     "--source", "FatSecret: McDonald's Chickenburger|https://www.fatsecret.de/Kalorien-Ern%C3%A4hrung/mcdonalds/chickenburger/1-portion|Per portion (127 g): 293 kcal, 11 g protein, 34 g carbs, 8.7 g fat",
     "--source", "NutriScan: McDonald's nutrition calculator|https://nutriscan.app/de/calculators/mcdonalds-nutrition-calculator|293 kcal, 11 g / 34 g / 8.7 g; says it uses McDonald's Germany figures",
     "--source", "CalorieOrder: McDonald's Germany nutrition calculator|https://calorieorder.com/mcdonalds-germany-nutrition-calculator/|Per 127 g portion: 293 kcal, 11 g sugar",
     "--source", "Yazio: Chickenburger, McDonald's|https://www.yazio.com/de/kalorientabelle/chickenburger-mc-donalds.html|1.7 g saturated fat, 2.3 g fiber, 1.5 g salt (listing is 324 kcal, portion may differ)",
     "--source", "McDonald's Germany: Chickenburger|https://www.mcdonalds.com/de/de-de/product/chickenburger-2401.html|official page; not readable from here (blocks this environment)"],
    # 2. "I drank this" + label photo (photo already stored, so cited with --source)
    ["add", "FUZE Tea Peach (black tea, Germany)", "116", "--drink", "--date", "2026-12-16", "--meal", "breakfast",
     "--amount", "1 bottle (400 ml)",
     "--protein", "0", "--carbs", "28", "--sugar", "28", "--fat", "0", "--sat-fat", "0", "--salt", "0.12",
     "--note", "Read from the bottle's nutrition label; assumes the whole bottle was drunk.",
     "--source", "Bottle nutrition label (photo)|data/evidence/2026-12-16-fuze-tea-label.jpg|Per 400 ml: 488 kJ / 116 kcal, 0 g fat, 0 g saturated fat, 28 g carbs, 28 g sugar, 0 g protein, 0.12 g salt"],
]

failures = 0


def run(log, *args, ok=True):
    r = subprocess.run([sys.executable, str(SCRIPT), "--file", str(log), *args], capture_output=True, text=True)
    if (r.returncode == 0) != ok:
        check(False, f"{' '.join(args[:2])}: exit {r.returncode}\n{r.stdout}{r.stderr}")
    return r


def check(cond, msg):
    global failures
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        failures += 1


with tempfile.TemporaryDirectory() as tmp:
    log = Path(tmp) / "log.json"
    log.write_text(json.dumps({"goal": 2000, "entries": []}))

    real = json.loads(REAL.read_text(encoding="utf-8"))["entries"]
    for args in REPLAY:
        run(log, *args)
    made = json.loads(log.read_text())["entries"]
    check(len(made) == len(REPLAY), f"replayed {len(REPLAY)} entries")
    for i, (m, r) in enumerate(zip(made, real), 1):
        diff = sorted(k for k in set(m) | set(r) if m.get(k) != r.get(k))
        check(not diff, f"entry #{i} ({r['food']}) matches the real log" + (f" — differs in {diff}" if diff else ""))

    out = run(log, "list", "2026-12-16").stdout
    check("409 kcal of 2000" in out and "food 293 · drinks 116" in out, "list shows the day's totals")

    dry = run(log, "add", "Label test", "50", "--drink", "--photo", str(HERE.parent / "data/evidence/2026-12-16-fuze-tea-label.jpg"),
              "--photo-detail", "Per 250 ml", "--dry-run").stdout
    e = json.loads(dry)
    check(e["sources"][0]["url"].startswith("data/evidence/") and e["sources"][0]["detail"] == "Per 250 ml",
          "--photo cites a copy under data/evidence/ with its detail")
    check(len(json.loads(log.read_text())["entries"]) == 2, "--dry-run leaves the log unchanged")

    run(log, "add", "Bad", "-1", ok=False)
    run(log, "add", "Bad", "1", "--source", "x|ftp://example.com", ok=False)
    run(log, "add", "Bad", "1", "--date", "16.12.2026", ok=False)
    check(len(json.loads(log.read_text())["entries"]) == 2, "bad input is rejected without writing")

    run(log, "remove", "2")
    check([x["food"] for x in json.loads(log.read_text())["entries"]] == [REPLAY[0][1]], "remove drops the numbered entry")

print("all passed" if not failures else f"{failures} failed")
sys.exit(1 if failures else 0)
