"""Find nutrition data without an AI model.

Three free sources, each returning `Candidate`s with per-100 g (or ml) values:

  builtin  js/foods.js — 186 common foods, rounded USDA FoodData Central energy
           values with realistic portions. Offline. Calories only.
  off      Open Food Facts — packaged and branded products by name or barcode,
           with full nutrients when the product page has them.
  page     a simple site reader: fetches one URL and pulls nutrition values out of
           schema.org JSON-LD or a nutrition table in the page text.

Standard library only.
"""
import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
FOODS_JS = REPO / "js" / "foods.js"
UA = "CalorAI-log-script/1.0 (personal food diary)"
NUTRIENT_KEYS = ("protein", "carbs", "sugar", "fiber", "fat", "satFat", "salt")


class LookupError_(Exception):
    pass


@dataclass
class Candidate:
    origin: str                      # builtin | off | page
    name: str
    per100: dict                     # kcal + any NUTRIENT_KEYS, per 100 g/ml
    unit: str = "g"                  # g or ml
    portion: tuple = ("100 g", 100)  # default (label, grams/ml)
    portions: list = field(default_factory=list)
    brand: str = ""
    url: str = ""
    drink: bool = False
    score: float = 0.0
    as_served: bool = False          # page values are for the portion shown, not per 100

    def title(self):
        return f"{self.name}" + (f" ({self.brand})" if self.brand else "")

    def per100_text(self):
        unit = "ml" if self.unit == "ml" else "g"
        bits = [f"{fmt(self.per100['kcal'])} kcal"] + [f"{fmt(self.per100[k])} g {LABELS[k]}" for k in NUTRIENT_KEYS if k in self.per100]
        return ("As shown: " if self.as_served else f"Per 100 {unit}: ") + ", ".join(bits)


LABELS = {"protein": "protein", "carbs": "carbs", "sugar": "sugar", "fiber": "fiber", "fat": "fat", "satFat": "saturated fat", "salt": "salt"}


def fmt(n):
    return f"{round(n, 2):g}"


def _get(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "de,en;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read().decode(r.headers.get_content_charset() or "utf-8", "replace")
    except urllib.error.HTTPError as e:
        hint = " (the site refuses automated requests)" if e.code in (401, 403) else ""
        raise LookupError_(f"{urllib.parse.urlparse(url).hostname} answered HTTP {e.code}{hint}")
    except (urllib.error.URLError, TimeoutError) as e:
        reason = getattr(e, "reason", e)
        raise LookupError_(f"could not reach {urllib.parse.urlparse(url).hostname}: {reason}"
                           " (if this session's network blocks the host, it has to be allowed first)")


def _tokens(s):
    return re.findall(r"[a-z0-9äöüß]+", s.lower())


def _score(query, name):
    q, n = _tokens(query), _tokens(name)
    if not q or not n:
        return 0.0
    hit = sum(1 for t in q if any(w == t or w.startswith(t) or t.startswith(w) and len(w) > 3 for w in n))
    cover = sum(1 for w in n if any(w == t or w.startswith(t) for t in q)) / len(n)
    return hit / len(q) + 0.25 * cover


# ---------- built-in list ----------
_ENTRY = re.compile(r"\{\s*name:\s*'((?:[^'\\]|\\.)*)',\s*kcal:\s*([\d.]+),\s*portions:\s*\[(.*)\]\s*\}")
_PORTION = re.compile(r"\[\s*'((?:[^'\\]|\\.)*)',\s*([\d.]+)\s*\]")


def builtin_foods():
    foods, section = [], ""
    for line in FOODS_JS.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*//\s*---\s*(.+?)\s*---", line)
        if m:
            section = m.group(1)
            continue
        m = _ENTRY.search(line)
        if not m:
            continue
        name = m.group(1).replace("\\'", "'")
        portions = [(p.replace("\\'", "'"), float(g)) for p, g in _PORTION.findall(m.group(3))]
        drink = section.lower().startswith("drink")
        foods.append(Candidate(
            origin="builtin", name=name, per100={"kcal": float(m.group(2))},
            unit="ml" if drink else "g", portion=portions[0] if portions else ("100 g", 100),
            portions=portions, drink=drink,
            url="https://fdc.nal.usda.gov/food-search?query=" + urllib.parse.quote(name)))
    return foods


def search_builtin(query, limit=5):
    hits = []
    for c in builtin_foods():
        c.score = _score(query, c.name)
        if c.score >= 0.5:
            hits.append(c)
    return sorted(hits, key=lambda c: -c.score)[:limit]


# ---------- Open Food Facts ----------
_OFF_NUTR = {"kcal": "energy-kcal_100g", "protein": "proteins_100g", "carbs": "carbohydrates_100g",
             "sugar": "sugars_100g", "fiber": "fiber_100g", "fat": "fat_100g",
             "satFat": "saturated-fat_100g", "salt": "salt_100g"}
_OFF_FIELDS = "code,product_name,product_name_de,product_name_en,brands,quantity,product_quantity,serving_quantity,serving_size,nutriments,categories_tags"


def _off_candidate(p, query=""):
    n = p.get("nutriments") or {}
    per100 = {}
    for k, f in _OFF_NUTR.items():
        v = n.get(f)
        if isinstance(v, (int, float)) and v >= 0:
            per100[k] = float(v)
    if "kcal" not in per100:
        return None
    name = p.get("product_name") or p.get("product_name_de") or p.get("product_name_en") or "(unnamed product)"
    brands = p.get("brands") or ""
    if isinstance(brands, list):
        brands = ", ".join(b.split(":", 1)[-1] for b in brands)
    qty = str(p.get("quantity") or "")
    cats = p.get("categories_tags") or []
    unit = "ml" if re.search(r"\d\s*(ml|cl|l)\b", qty.lower()) or "en:beverages" in cats else "g"
    drink = unit == "ml" or "en:beverages" in cats
    pq, sq = p.get("product_quantity"), p.get("serving_quantity")
    portions = []
    if isinstance(sq, (int, float)) and sq > 0:
        portions.append((f"1 serving ({fmt(float(sq))} {unit})", float(sq)))
    if isinstance(pq, (int, float)) and pq > 0:
        portions.append((f"1 {'bottle' if drink else 'package'} ({fmt(float(pq))} {unit})", float(pq)))
    portions.append((f"100 {unit}", 100.0))
    # A drink is usually the whole bottle; food, one serving.
    default = portions[-2] if drink and len(portions) > 1 and pq else portions[0]
    code = str(p.get("code") or "")
    return Candidate(origin="off", name=name, brand=brands, per100=per100, unit=unit, portion=default,
                     portions=portions, drink=drink, score=_score(query, f"{name} {brands}") if query else 1.0,
                     url=f"https://world.openfoodfacts.org/product/{code}" if code else "https://world.openfoodfacts.org/")


def plausible(c):
    """Reject entries whose numbers can't be right (bad data entry happens on open databases)."""
    v = c.per100
    p, carb, fat = v.get("protein", 0), v.get("carbs", 0), v.get("fat", 0)
    if p + carb + fat + v.get("fiber", 0) + v.get("salt", 0) > 105 or v["kcal"] > 900:
        return False
    if v.get("sugar", 0) > carb + 0.5 and "carbs" in v or v.get("satFat", 0) > fat + 0.5 and "fat" in v:
        return False
    if all(k in v for k in ("protein", "carbs", "fat")):
        est = 4 * p + 4 * carb + 9 * fat
        if abs(est - v["kcal"]) > max(40, 0.35 * v["kcal"]):
            return False
    return True


def rank(c, drink=None):
    complete = len([k for k in NUTRIENT_KEYS if k in c.per100])
    unit_known = 1 if c.portions and len(c.portions) > 1 else 0
    kind = 0 if drink is None else (1 if c.drink == drink else -1)
    return (round(c.score, 1), kind, complete + unit_known)


def _off_hits(q):
    url = ("https://search.openfoodfacts.org/search?" +
           urllib.parse.urlencode({"q": q, "page_size": 20, "fields": _OFF_FIELDS}))
    return json.loads(_get(url)).get("hits", [])


def search_off(query, limit=5, drink=None):
    """Search by name. The search needs every word to match, so with no results it
    retries with one word left out; candidates are still scored against the full query."""
    hits, used = _off_hits(query), query
    words = query.split()
    if not hits and len(words) > 1:
        for drop in sorted(range(len(words)), key=lambda i: len(words[i])):
            used = " ".join(w for i, w in enumerate(words) if i != drop)
            hits = _off_hits(used)
            if hits:
                break
    out = [c for c in (_off_candidate(p, query) for p in hits) if c and plausible(c)]
    for c in out:
        c.searched = used
    return sorted(out, key=lambda c: rank(c, drink), reverse=True)[:limit]


def off_barcode(code):
    if not re.fullmatch(r"\d{6,14}", code):
        raise LookupError_(f"not a barcode: {code}")
    data = json.loads(_get(f"https://world.openfoodfacts.org/api/v2/product/{code}.json?fields={_OFF_FIELDS}"))
    if data.get("status") != 1:
        raise LookupError_(f"Open Food Facts has no product {code}")
    c = _off_candidate(data["product"])
    if not c:
        raise LookupError_(f"Open Food Facts product {code} has no energy value")
    return c


# ---------- site reader ----------
_LD_MAP = {"calories": "kcal", "proteinContent": "protein", "carbohydrateContent": "carbs", "sugarContent": "sugar",
           "fiberContent": "fiber", "fatContent": "fat", "saturatedFatContent": "satFat"}
# label patterns in page text (German and English), in the order a nutrition table lists them
_TEXT_LABELS = [
    ("kcal", r"brennwert|energie|energy|kalorien|calories"),
    ("fat", r"\bfett\b(?!s)|\b(?:total )?fat\b"),
    ("satFat", r"(?:davon )?gesättigte fettsäuren|saturated fat|saturates|of which saturates"),
    ("carbs", r"kohlenhydrate|carbohydrates?|\bcarbs\b"),
    ("sugar", r"(?:davon )?zucker\b|\bsugars?\b"),
    ("fiber", r"ballaststoffe|fib(?:re|er)\b"),
    ("protein", r"eiweiß|eiweiss|\bprote(?:in|ine|ins)\b"),
    ("salt", r"\bsalz\b|\bsalt\b"),
]
_NUM = r"<?\s*(\d+(?:[.,]\d+)?)"


def _num(s):
    return float(s.replace(",", "."))


def _walk_ld(obj):
    if isinstance(obj, dict):
        if obj.get("@type") == "NutritionInformation" or any(k in obj for k in ("calories", "proteinContent")):
            yield obj
        for v in obj.values():
            yield from _walk_ld(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from _walk_ld(v)


def _from_jsonld(page):
    for block in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', page, flags=re.S | re.I):
        try:
            data = json.loads(html.unescape(block))
        except ValueError:
            continue
        for n in _walk_ld(data):
            vals = {}
            for k, key in _LD_MAP.items():
                m = re.search(r"(\d+(?:[.,]\d+)?)\s*(mg)?", str(n.get(k, "")))
                if m:
                    vals[key] = _num(m.group(1)) / (1000 if m.group(2) else 1)
            m = re.search(r"(\d+(?:[.,]\d+)?)\s*(mg|g)?", str(n.get("sodiumContent", "")))
            if m:
                vals["salt"] = round(_num(m.group(1)) / (1000 if m.group(2) == "mg" else 1) * 2.5, 2)
            if "kcal" in vals:
                return [vals], str(n.get("servingSize", "")).strip()
    return None, ""


def _page_text(page):
    page = re.sub(r"<(script|style|noscript)\b.*?</\1>", " ", page, flags=re.S | re.I)
    page = re.sub(r"<[^>]+>", " ", page)
    return re.sub(r"\s+", " ", html.unescape(page))


def _from_text(text):
    """Return columns: list of dicts, one per number column of the nutrition table."""
    low = text.lower()
    hits = []
    for key, pat in _TEXT_LABELS:
        for m in re.finditer(pat, low):
            hits.append((m.start(), m.end(), key))
    hits.sort(key=lambda h: (h[0], -(h[1] - h[0])))
    kept, end = [], -1
    for h in hits:                  # drop "fat" inside "saturated fat" and the like
        if h[0] >= end:
            kept.append(h)
            end = h[1]
    hits = kept
    found = {}
    for i, (s, e, key) in enumerate(hits):
        if key in found:
            continue
        nxt = hits[i + 1][0] if i + 1 < len(hits) else len(text)
        seg = text[e:min(nxt, e + 90)]
        if key == "kcal":
            nums = [_num(x) for x in re.findall(r"(\d+(?:[.,]\d+)?)\s*kcal", seg, flags=re.I)]
            if not nums:  # "Energy 81 kJ (19 kcal)" style, or "kcal 293"
                nums = [_num(x) for x in re.findall(r"kcal\s*(\d+(?:[.,]\d+)?)", seg, flags=re.I)]
        else:
            nums = [_num(x) for x in re.findall(_NUM + r"\s*(?:g|mg)\b", seg)]
        if nums:
            found[key] = nums[:3]
    if "kcal" not in found:
        return []
    width = max(len(v) for v in found.values())
    return [{k: v[c] for k, v in found.items() if c < len(v)} for c in range(width)]


def read_page(url):
    """Fetch a URL (or a local file path) and return (columns, serving_text, title)."""
    if re.match(r"https?://", url):
        page = _get(url)
    else:
        page = Path(url).expanduser().read_text(encoding="utf-8", errors="replace")
    t = re.search(r"<title[^>]*>(.*?)</title>", page, flags=re.S | re.I)
    title = re.sub(r"\s+", " ", html.unescape(t.group(1))).strip() if t else url
    cols, serving = _from_jsonld(page)
    if not cols:
        cols = _from_text(_page_text(page))
    if not cols:
        raise LookupError_("found no nutrition values (calories) on that page")
    return cols, serving, title


def page_candidate(url, column=1, per100=False):
    cols, serving, title = read_page(url)
    if not 1 <= column <= len(cols):
        raise LookupError_(f"the page's table has {len(cols)} column(s); --column {column} doesn't exist")
    vals = cols[column - 1]
    if "kcal" not in vals:
        raise LookupError_(f"column {column} has no calories")
    c = Candidate(origin="page", name=title[:80], per100=vals, url=url if re.match(r"https?://", url) else "",
                  as_served=not per100, portion=(serving or "as listed", 100.0))
    c.columns = cols
    return c


def scale(c, grams):
    """Values for `grams` of a candidate (or as listed, for page values that aren't per 100)."""
    f = 1.0 if c.as_served else grams / 100.0
    out = {"calories": round(c.per100["kcal"] * f)}
    for k in NUTRIENT_KEYS:
        if k in c.per100:
            v = c.per100[k] * f
            out[k] = round(v, 2) if k == "salt" or v < 1 else round(v, 1)
    return out


def find(query, offline=False, limit=5, drink=None):
    """Built-in full matches first, then Open Food Facts, then partial built-in matches."""
    builtin = search_builtin(query, limit)
    full = [c for c in builtin if c.score >= 1.0]
    partial = [c for c in builtin if c.score < 1.0]
    off, error = [], None
    if not offline:
        try:
            off = search_off(query, limit, drink)
        except LookupError_ as e:
            error = str(e)
    return (full + off + partial)[:limit + 2], error
