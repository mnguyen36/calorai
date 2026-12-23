#!/usr/bin/env python3
"""Add, list and remove entries in data/food-log.json, and publish them.

Changes to data/food-log.json are committed and pushed unless --no-push is given.

Examples
  # add a food, today's date and a meal picked from the time of day
  scripts/log_food.py add "Chickenburger (McDonald's Germany)" 293 --amount "1 burger (127 g)" \
      --protein 11 --carbs 34 --sugar 11 --fat 8.7 \
      --source "FatSecret|https://www.fatsecret.de/...|Per 127 g: 293 kcal"

  # add a drink with a label photo as evidence, then commit and push
  scripts/log_food.py add "FUZE Tea Peach" 116 --drink --amount "1 bottle (400 ml)" \
      --carbs 28 --sugar 28 --photo ~/label.jpg --push

  # no calories given: look it up (built-in USDA list, then Open Food Facts)
  scripts/log_food.py add "banana" --push
  scripts/log_food.py add "FUZE Tea Peach" --drink --pick 2      # take the 2nd match shown
  scripts/log_food.py add "Coke" --barcode 5449000000996           # exact product
  scripts/log_food.py add "Chickenburger" --url https://example.com/nutrition --column 2
  scripts/log_food.py lookup "skyr"                                # just show matches

  scripts/log_food.py list                # today's entries with their numbers
  scripts/log_food.py list 2026-12-16
  scripts/log_food.py remove 3 --push     # remove entry #3 as numbered by `list`

Dates and the default meal use the CALORAI_TZ time zone (default Europe/Berlin).
Uses only the Python standard library.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nutrition_lookup as L  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
DEFAULT_FILE = REPO / "data" / "food-log.json"
EVIDENCE_DIR = REPO / "data" / "evidence"
TZ = ZoneInfo(os.environ.get("CALORAI_TZ", "Europe/Berlin"))
MEALS = ("breakfast", "lunch", "dinner", "snack")
# (json key, flag, label) — grams
NUTRIENTS = (("protein", "protein", "protein"), ("carbs", "carbs", "carbs"), ("sugar", "sugar", "sugar"),
             ("fiber", "fiber", "fiber"), ("fat", "fat", "fat"), ("satFat", "sat-fat", "sat. fat"),
             ("salt", "salt", "salt"))
KEY_ORDER = ("date", "meal", "category", "food", "amount", "calories") + tuple(n[0] for n in NUTRIENTS) + ("note", "sources")


def die(msg):
    print(f"error: {msg}", file=sys.stderr)
    sys.exit(1)


def now():
    return datetime.now(TZ)


def meal_for_hour(h):
    if 4 <= h < 11:
        return "breakfast"
    if 11 <= h < 15:
        return "lunch"
    if 17 <= h < 22:
        return "dinner"
    return "snack"


def load(path):
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        data = {"goal": 2000, "entries": []}
    except json.JSONDecodeError as e:
        die(f"{path} is not valid JSON: {e}")
    if not isinstance(data.get("entries"), list):
        die(f"{path} has no 'entries' list")
    return data


def save(path, data):
    Path(path).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def tidy(n):
    """116.0 -> 116, keep 8.7 as is."""
    return int(n) if float(n).is_integer() else n


def fmt_num(n):
    return f"{n:g}"


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40] or "item"


def parse_source(text):
    parts = [p.strip() for p in text.split("|")]
    if len(parts) == 1:
        url, label, detail = parts[0], "", ""
    else:
        label, url, detail = parts[0], parts[1], "|".join(parts[2:]).strip()
    scheme = urlparse(url).scheme
    if scheme not in ("http", "https"):
        if scheme or url.startswith("/") or not (REPO / url).is_file():
            die(f"source URL must be http(s) or a file in the repo, got: {url}")
    src = {"label": label or (urlparse(url).hostname or Path(url).name), "url": url}
    if detail:
        src["detail"] = detail
    return src


def ordered(entry):
    return {k: entry[k] for k in KEY_ORDER if k in entry} | {k: v for k, v in entry.items() if k not in KEY_ORDER}


def describe(i, e):
    nut = ", ".join(f"{lab} {fmt_num(e[k])} g" for k, _, lab in NUTRIENTS if e.get(k) is not None)
    amount = f" — {e['amount']}" if e.get("amount") else ""
    src = len(e.get("sources") or [])
    return (f"#{i:<3} {e['date']} {e.get('meal', 'snack'):<9} {e.get('category', 'food'):<5} "
            f"{fmt_num(e['calories']):>6} kcal  {e['food']}{amount}"
            + (f"\n      {nut}" if nut else "")
            + f"\n      {src} source{'s' if src != 1 else ''}" + ("" if src else " (estimate)"))


def day_summary(data, date):
    items = [(i, e) for i, e in enumerate(data["entries"], 1) if e.get("date") == date]
    total = sum(e["calories"] for _, e in items)
    goal = data.get("goal", 2000)
    lines = [describe(i, e) for i, e in items] or ["(nothing logged)"]
    by_cat = {c: sum(e["calories"] for _, e in items if e.get("category", "food") == c) for c in ("food", "drink")}
    for r in data.get("activity", []):
        if r.get("date") == date:
            lines.append(activity_line(r) + (f" · net {total - r['burned']:+g} kcal (eaten − burned)" if r.get("burned") is not None else ""))
    target, how = goal, f"{goal} goal"
    if data.get("netGoal") is not None:
        # Net goal: the target is what the day burned plus netGoal; until the day's burn
        # is in, the average burn of the 7 readings nearest to it stands in (an estimate).
        net_goal = data["netGoal"]
        readings = {r["date"]: r for r in data.get("activity", []) if r.get("burned") is not None}
        today = datetime.now().date().isoformat()
        # A reading is the whole day's burn if it was taken after 11 pm (or has no time).
        whole = lambda d: d in readings and (str(readings[d]["asOf"]).startswith("23:") if readings[d].get("asOf") else d < today)
        if whole(date):
            target, how = readings[date]["burned"] + net_goal, f"burned {readings[date]['burned']:g}, net goal {net_goal:g}"
        else:
            near = sorted((d for d in readings if d != date and whole(d)),
                          key=lambda d: abs((datetime.fromisoformat(d) - datetime.fromisoformat(date)).days))[:7]
            if near:
                avg = sum(readings[d]["burned"] for d in near) / len(near)
                so_far = readings.get(date, {}).get("burned") or 0
                if so_far > avg:
                    target, how = round(so_far) + net_goal, f"≈ burned so far {so_far:g}, net goal {net_goal:g}"
                else:
                    target, how = round(avg) + net_goal, f"≈ average burn of {len(near)} days, net goal {net_goal:g}"
    lines.append(f"{date}: {fmt_num(total)} kcal of {fmt_num(target)} ({how}; "
                 f"{'%g over' % (total - target) if total > target else '%g left' % (target - total)}) · "
                 f"food {fmt_num(by_cat['food'])} · drinks {fmt_num(by_cat['drink'])}")
    if data.get("proteinGoal") and items:
        prot = sum(e.get("protein") or 0 for _, e in items)
        lines[-1] += f" · protein {fmt_num(round(prot, 1))} of {fmt_num(data['proteinGoal'])} g"
    return "\n".join(lines)


# ---------- git ----------
def git(*args, check=True):
    r = subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True)
    if check and r.returncode != 0:
        die(f"git {' '.join(args)} failed:\n{r.stderr.strip()}")
    return r.stdout.strip()


def default_branch():
    out = git("ls-remote", "--symref", "origin", "HEAD", check=False)
    m = re.search(r"ref: refs/heads/(\S+)\s+HEAD", out)
    return m.group(1) if m else None


def publish(paths, message, trailers):
    """Commit the given files and push to the current branch and the repo's default branch."""
    branch = git("rev-parse", "--abbrev-ref", "HEAD")
    targets = [branch]
    dflt = default_branch()
    if dflt and dflt != branch:
        targets.append(dflt)
    # Refuse to push over commits we don't have, on any target.
    for t in targets:
        if git("ls-remote", "--heads", "origin", t, check=False):
            git("fetch", "-q", "origin", t)
            if subprocess.run(["git", "merge-base", "--is-ancestor", "FETCH_HEAD", "HEAD"], cwd=REPO).returncode != 0:
                die(f"origin/{t} has commits this checkout lacks; pull/merge first. Nothing was pushed "
                    f"(the change is saved locally but not committed).")
    git("add", *[str(p) for p in paths])
    if EVIDENCE_DIR.is_dir() and Path(paths[0]).resolve() == DEFAULT_FILE.resolve():
        git("add", str(EVIDENCE_DIR))   # photos saved by an earlier --no-push run
    msg = message + ("\n\n" + "\n".join(trailers) if trailers else "")
    git("commit", "-q", "-m", msg)
    for t in targets:
        for attempt in range(4):
            r = subprocess.run(["git", "push", "-q", "origin", f"HEAD:{t}"], cwd=REPO, capture_output=True, text=True)
            if r.returncode == 0:
                break
            time.sleep(2 ** (attempt + 1))
        else:
            die(f"push to {t} failed:\n{r.stderr.strip()}")
    print(f"committed {git('rev-parse', '--short', 'HEAD')} and pushed to {', '.join(targets)}")


def evidence_path(photo, date, name):
    """Where a photo will be stored under data/evidence/: (source, destination, repo-relative path)."""
    src = Path(photo).expanduser()
    if not src.is_file():
        die(f"photo not found: {src}")
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    ext = src.suffix.lower() or ".jpg"
    dest, n = EVIDENCE_DIR / f"{date}-{slug(name)}{ext}", 2
    while dest.exists():
        dest, n = EVIDENCE_DIR / f"{date}-{slug(name)}-{n}{ext}", n + 1
    return src, dest, dest.relative_to(REPO).as_posix()


def should_push(a):
    """Entries in the real log are always published unless --no-push; other files never are unless --push."""
    if a.push is not None:
        return a.push
    return Path(a.file).resolve() == DEFAULT_FILE.resolve()


# ---------- commands ----------
def show_candidates(cands, picked):
    for i, c in enumerate(cands, 1):
        mark = "→" if i == picked else " "
        where = {"builtin": "built-in USDA list", "off": "Open Food Facts", "page": "page"}[c.origin]
        print(f" {mark}{i}. {c.title()} [{where}]  {c.per100_text()}")
        if c.portions:
            print(f"      portions: {', '.join(p for p, _ in c.portions)}")


def lookup_candidates(a):
    """Return (candidates, picked index) for --url, --barcode or a name search."""
    try:
        if a.url:
            c = L.page_candidate(a.url, a.column, a.per100)
            print(f"read {a.url}: {len(c.columns)} column(s) of values")
            for i, col in enumerate(c.columns, 1):
                print(f"   column {i}: " + ", ".join(f"{k} {L.fmt(v)}" for k, v in col.items()))
            return [c], 1
        if a.barcode:
            return [L.off_barcode(a.barcode)], 1
        cands, err = L.find(a.query if hasattr(a, "query") else a.food, offline=a.offline,
                           drink=True if getattr(a, "drink", False) else False if getattr(a, "food_cat", False) else None)
    except L.LookupError_ as e:
        die(str(e))
    if err:
        print(f"note: Open Food Facts search failed ({err}); showing built-in matches only")
    partial = {c.searched for c in cands if getattr(c, "searched", None) and c.searched != (getattr(a, "query", None) or a.food)}
    if partial:
        print(f"note: Open Food Facts had nothing for the full name; searched for '{', '.join(partial)}' instead")
    if not cands:
        die("no match found. Give the calories yourself, or use --barcode or --url")
    if not 1 <= a.pick <= len(cands):
        die(f"--pick must be 1..{len(cands)}")
    return cands, a.pick


def portion_for(c, a):
    unit = "ml" if c.unit == "ml" else "g"
    if a.grams is not None:
        if a.grams <= 0:
            die("--grams must be positive")
        return a.grams, a.amount or f"{fmt_num(a.grams)} {unit}"
    if a.portion:
        for label, g in c.portions:
            if a.portion.lower() in label.lower():
                break
        else:
            die(f"no portion matching '{a.portion}'; choose from: {', '.join(p for p, _ in c.portions)} (or use --grams)")
    else:
        label, g = c.portion
    if c.as_served:
        return g, a.amount or (label if label != "as listed" else "")
    text = label if re.search(r"\d\s*(g|ml)\b|\(", label) else f"{label} ({fmt_num(g)} {unit})"
    return g, a.amount or text


def source_for(c, amount):
    label = {"builtin": f"USDA FoodData Central (CalorAI built-in list): {c.name}",
             "off": f"Open Food Facts: {c.title()}",
             "page": c.name}[c.origin]
    src = {"label": label, "url": c.url} if c.url else {"label": label}
    src["detail"] = c.per100_text() + (f"; logged {amount}" if amount and not c.as_served else "")
    return src


def cmd_lookup(a):
    a.pick = 1
    cands, picked = lookup_candidates(a)
    show_candidates(cands, picked)


def cmd_add(a):
    data = load(a.file)
    if a.calories is not None and a.calories < 0:
        die("calories can't be negative")
    looked = None
    if a.calories is None or a.barcode or a.url:
        cands, picked = lookup_candidates(a)
        looked = cands[picked - 1]
        show_candidates(cands, picked)
        if looked.origin != "page" and looked.score < 1.0 and not a.barcode:
            print("warning: weak name match — check it, or re-run with --pick N, --barcode or --url")
        grams, amount_text = portion_for(looked, a)
        vals = L.scale(looked, grams)
    stamp = now()
    date = a.date or stamp.strftime("%Y-%m-%d")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        die(f"date must be YYYY-MM-DD, got {date}")
    entry = {
        "date": date,
        "meal": a.meal or (meal_for_hour(stamp.hour) if not a.date else "snack"),
        "category": "drink" if a.drink else "food" if a.food_cat or not looked else ("drink" if looked.drink else "food"),
        "food": a.food.strip(),
        "calories": tidy(a.calories if a.calories is not None else vals["calories"]),
    }
    amount = a.amount or (amount_text if looked else None)
    if amount:
        entry["amount"] = amount
    for key, flag, _ in NUTRIENTS:
        v = getattr(a, flag.replace("-", "_"))
        if v is None and looked:
            v = vals.get(key)
        if v is not None:
            if v < 0:
                die(f"--{flag} can't be negative")
            entry[key] = tidy(v)
    if a.note:
        entry["note"] = a.note
    sources = [parse_source(s) for s in a.source or []]
    if looked:
        sources.append(source_for(looked, amount))
    files = [Path(a.file)]
    if a.photo:
        src, dest, rel = evidence_path(a.photo, date, a.food)
        photo_src = {"label": a.photo_label or "Nutrition label (photo)", "url": rel}
        if a.photo_detail:
            photo_src["detail"] = a.photo_detail
        sources.append(photo_src)
        if not a.dry_run:
            shutil.copyfile(src, dest)
            files.append(dest)
    if sources:
        entry["sources"] = sources
    entry = ordered(entry)

    if a.dry_run:
        print(json.dumps(entry, indent=2, ensure_ascii=False))
        return
    data["entries"].append(entry)
    save(a.file, data)
    print("added:")
    print(describe(len(data["entries"]), entry))
    print(day_summary(data, date).splitlines()[-1])
    if should_push(a):
        publish(files, f"Log {entry['food']} ({fmt_num(entry['calories'])} kcal) on {date}", a.trailer or [])


ACTIVITY_FIELDS = (("burned", "burned", "kcal burned"), ("steps", "steps", "steps"), ("distanceKm", "km", "km"),
                   ("moveMin", "move-min", "move min"), ("heartPts", "heart-pts", "heart pts"))


def activity_line(r):
    bits = [f"{fmt_num(r[k])} {lab}" for k, _, lab in ACTIVITY_FIELDS if r.get(k) is not None]
    when = f", as of {r['asOf']}" if r.get("asOf") else ""
    return f"activity ({r.get('source', '?')}{when}): " + ", ".join(bits)


def cmd_activity(a):
    """Record a day's activity totals. A newer reading from the same source replaces the old one."""
    data = load(a.file)
    stamp = now()
    date = a.date or stamp.strftime("%Y-%m-%d")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        die(f"date must be YYYY-MM-DD, got {date}")
    rec = {"date": date, "source": a.source_name, "asOf": a.as_of or (None if a.date else stamp.strftime("%H:%M"))}
    if a.mi is not None and a.km is None:
        a.km = round(a.mi * 1.609344, 2)
    for key, flag, _ in ACTIVITY_FIELDS:
        v = getattr(a, flag.replace("-", "_"))
        if v is not None:
            if v < 0:
                die(f"--{flag} can't be negative")
            rec[key] = tidy(v)
    if a.mi is not None:
        rec["distanceMi"] = tidy(a.mi)
    if "burned" not in rec and "steps" not in rec:
        die("give at least --burned or --steps")
    if a.note:
        rec["note"] = a.note
    files = [Path(a.file)]
    details = a.photo_detail or []
    for i, photo in enumerate(a.photo or []):
        src, dest, rel = evidence_path(photo, date, f"{a.source_name} activity")
        detail = details[i] if i < len(details) else None
        rec.setdefault("sources", []).append({"label": f"{a.source_name} screenshot", "url": rel,
                                              **({"detail": detail} if detail else {})})
        shutil.copyfile(src, dest)
        files.append(dest)
    rec = {k: v for k, v in rec.items() if v is not None}
    acts = data.setdefault("activity", [])
    old = [r for r in acts if r.get("date") == date and r.get("source") == a.source_name]
    data["activity"] = [r for r in acts if r not in old] + [rec]
    data["activity"].sort(key=lambda r: r["date"])
    save(a.file, data)
    print(("updated " if old else "added ") + activity_line(rec))
    print(day_summary(data, date).splitlines()[-1])
    if should_push(a):
        publish(files, f"Log {a.source_name} activity on {date}: "
                       + ", ".join(f"{fmt_num(rec[k])} {lab}" for k, _, lab in ACTIVITY_FIELDS[:2] if k in rec), a.trailer or [])


def cmd_edit(a):
    """Change fields of one entry in place; sources and photos stay."""
    data = load(a.file)
    if not 1 <= a.number <= len(data["entries"]):
        die(f"no entry #{a.number}; `list` shows the numbers")
    e = data["entries"][a.number - 1]
    before = describe(a.number, e)
    changed = []
    for field_, val in (("food", a.name), ("amount", a.amount), ("note", a.note), ("meal", a.meal), ("date", a.date)):
        if val is not None:
            if field_ == "date" and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", val):
                die(f"date must be YYYY-MM-DD, got {val}")
            e[field_] = val
            changed.append(field_)
    if a.calories is not None:
        if a.calories < 0:
            die("calories can't be negative")
        e["calories"] = tidy(a.calories)
        changed.append("calories")
    if a.drink or a.food_cat:
        e["category"] = "drink" if a.drink else "food"
        changed.append("category")
    for key, flag, _ in NUTRIENTS:
        v = getattr(a, flag.replace("-", "_"))
        if v is not None:
            if v < 0:
                die(f"--{flag} can't be negative")
            e[key] = tidy(v)
            changed.append(key)
    if not changed:
        die("nothing to change; give at least one field")
    data["entries"][a.number - 1] = ordered(e)
    save(a.file, data)
    print("was:\n" + before + "\nnow:\n" + describe(a.number, e))
    print(day_summary(data, e["date"]).splitlines()[-1])
    if should_push(a):
        publish([Path(a.file)], f"Correct {e['food']} on {e['date']}: {', '.join(changed)}", a.trailer or [])


def cmd_list(a):
    data = load(a.file)
    print(day_summary(data, a.date or now().strftime("%Y-%m-%d")))


def cmd_remove(a):
    data = load(a.file)
    if not 1 <= a.number <= len(data["entries"]):
        die(f"no entry #{a.number}; `list` shows the numbers")
    e = data["entries"].pop(a.number - 1)
    save(a.file, data)
    print("removed:")
    print(describe(a.number, e))
    if should_push(a):
        publish([Path(a.file)], f"Remove {e['food']} ({fmt_num(e['calories'])} kcal) from {e['date']}", a.trailer or [])


def main():
    p = argparse.ArgumentParser(description="Maintain the CalorAI food log.", formatter_class=argparse.RawDescriptionHelpFormatter, epilog=__doc__)
    p.add_argument("--file", default=str(DEFAULT_FILE), help="log file (default: data/food-log.json)")
    sub = p.add_subparsers(dest="cmd", required=True)

    pub = argparse.ArgumentParser(add_help=False)
    pub.add_argument("--push", action=argparse.BooleanOptionalAction, default=None,
                     help="commit and push to this branch and the default branch "
                          "(default: on for data/food-log.json, off for any other --file)")
    pub.add_argument("--trailer", action="append", help="line appended to the commit message (repeatable)")

    ad = sub.add_parser("add", parents=[pub], help="add an entry")
    ad.add_argument("food")
    ad.add_argument("calories", type=float, nargs="?", help="omit to look the food up")
    ad.add_argument("--date", help="YYYY-MM-DD (default: today)")
    ad.add_argument("--meal", choices=MEALS, help="default: from the time of day, or snack with --date")
    ad.add_argument("--drink", action="store_true", help="category drink")
    ad.add_argument("--food", dest="food_cat", action="store_true", help="category food (default, unless a lookup finds a drink)")
    ad.add_argument("--amount", help='e.g. "1 bottle (400 ml)"')
    for _, flag, lab in NUTRIENTS:
        ad.add_argument(f"--{flag}", type=float, metavar="G", help=f"{lab} in grams")
    ad.add_argument("--note")
    ad.add_argument("--source", action="append", metavar="LABEL|URL|DETAIL",
                    help="evidence link; repeatable. URL alone also works")
    ad.add_argument("--photo", help="copy an image into data/evidence/ and cite it")
    ad.add_argument("--photo-label", help='label for --photo (default "Nutrition label (photo)")')
    ad.add_argument("--photo-detail", help="what the photo shows, e.g. per-serving figures")
    ad.add_argument("--dry-run", action="store_true", help="print the entry, change nothing")
    lk = argparse.ArgumentParser(add_help=False)
    lk.add_argument("--barcode", help="look up this exact product on Open Food Facts")
    lk.add_argument("--url", help="read nutrition values from this page (or a local HTML file)")
    lk.add_argument("--column", type=int, default=1, help="which number column of the page's table to use (default 1)")
    lk.add_argument("--per100", action="store_true", help="the page's values are per 100 g/ml (scale by the portion)")
    lk.add_argument("--offline", action="store_true", help="search only the built-in list")
    for g in (ad,):
        for act in lk._actions:
            g._add_action(act)
    ad.add_argument("--pick", type=int, default=1, help="use match N from the list a lookup prints")
    ad.add_argument("--grams", type=float, help="amount eaten in g (or ml), to scale looked-up values")
    ad.add_argument("--portion", help='a portion the lookup lists, e.g. "1 medium"')
    ad.set_defaults(func=cmd_add)

    lu = sub.add_parser("lookup", parents=[lk], help="show matches for a food without logging it")
    lu.add_argument("query")
    lu.set_defaults(func=cmd_lookup)

    ac = sub.add_parser("activity", parents=[pub], help="record a day's activity (calories burned, steps)")
    ac.add_argument("--source", dest="source_name", default="Google Fit", help='tracker name (default "Google Fit")')
    ac.add_argument("--date", help="YYYY-MM-DD (default: today)")
    ac.add_argument("--as-of", help="time of the reading, HH:MM (default: now, for today)")
    ac.add_argument("--burned", type=float, help="total calories burned so far, including resting")
    ac.add_argument("--steps", type=float)
    ac.add_argument("--km", type=float, help="distance in km")
    ac.add_argument("--mi", type=float, help="distance in miles (stored as both)")
    ac.add_argument("--move-min", type=float, help="Google Fit Move Minutes")
    ac.add_argument("--heart-pts", type=float, help="Google Fit Heart Points")
    ac.add_argument("--note")
    ac.add_argument("--photo", action="append", help="screenshot to keep under data/evidence/ as the source (repeatable)")
    ac.add_argument("--photo-detail", action="append", help="what the screenshot shows (repeatable, one per --photo, in order)")
    ac.set_defaults(func=cmd_activity)

    ed = sub.add_parser("edit", parents=[pub], help="correct an entry by the number `list` shows")
    ed.add_argument("number", type=int)
    ed.add_argument("--name", help="new food name")
    ed.add_argument("--calories", type=float)
    ed.add_argument("--amount")
    ed.add_argument("--note")
    ed.add_argument("--meal", choices=MEALS)
    ed.add_argument("--date")
    ed.add_argument("--drink", action="store_true", help="make it a drink")
    ed.add_argument("--food", dest="food_cat", action="store_true", help="make it food")
    for _, flag, lab in NUTRIENTS:
        ed.add_argument(f"--{flag}", type=float, metavar="G", help=f"{lab} in grams")
    ed.set_defaults(func=cmd_edit)

    ls = sub.add_parser("list", help="show one day's entries and totals")
    ls.add_argument("date", nargs="?")
    ls.set_defaults(func=cmd_list)

    rm = sub.add_parser("remove", parents=[pub], help="remove an entry by the number `list` shows")
    rm.add_argument("number", type=int)
    rm.set_defaults(func=cmd_remove)

    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
