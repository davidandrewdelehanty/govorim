#!/usr/bin/env python3
"""Repair scanning and conversion damage in the Russian FB2 texts.

Only text between tags is touched and no paragraph is added or removed, so
jump points and saved positions stay where they are.
    python3 tools/clean_texts.py [--dry]
"""
import collections, json, os, re, sys

DRY = "--dry" in sys.argv
TO_CYR = dict(zip("ABEKMHOPCTXaeopcxyiIk", "АВЕКМНОРСТХаеорсхуіІк"))
TO_LAT = {v: k for k, v in TO_CYR.items()}
TO_LAT.update({"ё": "ë", "Ё": "Ë"})
# accented Latin letters that came out as Cyrillic in French and German
ACCENT = {"й": "é", "и": "è", "И": "é", "Й": "ê", "Б": "â", "Ж": "ö", "ц": "ö",
          "Д": "ä", "Э": "ü", "з": "ç", "Х": "è"}
KEEP = {"Pravoslaviй", "Нирpotragus", "ХpidХmiques", "chХre"}
count = collections.Counter()

def cyr(c): return "\u0400" <= c <= "\u04ff"
def lat(c): return c.isascii() and c.isalpha()

def fix_word(m):
    w = m.group()
    c = [x for x in w if cyr(x)]; l = [x for x in w if lat(x)]
    if not c or not l or w in KEEP:
        return w
    own_c = any(x not in TO_LAT for x in c)
    own_l = any(x not in TO_CYR for x in l)
    out = w
    if own_c and not own_l:
        out = "".join(TO_CYR.get(x, x) for x in w)
    elif own_l and not own_c:
        out = "".join(TO_LAT.get(x, x) for x in w)
    elif not own_c and not own_l:
        # every letter is a look-alike: go by the words around it
        near = m.string[max(0, m.start() - 30):m.start()] + m.string[m.end():m.end() + 30]
        table = TO_CYR if sum(map(cyr, near)) >= sum(map(lat, near)) else TO_LAT
        out = "".join(table.get(x, x) for x in w)
    elif len(l) >= 2 and all(x in ACCENT or x in TO_LAT for x in c):
        if not (w[0] in ACCENT and w[0] in "БД"):
            out = "".join(("Ê" if i == 0 and x == "Й" else ACCENT.get(x)) or TO_LAT.get(x, x)
                          for i, x in enumerate(w))
    if out != w:
        count["look-alike letters"] += 1
    return out

def spaced(m):
    parts = m.group().strip("_").split("_")
    count["underscores"] += 1
    if all(len(p) <= 1 for p in parts[1:]):
        return "".join(parts)
    return " ".join(p for p in parts if p)

DOTS = re.compile(r"^[\s.…·—–_-]*$")

def clean(t):
    t, n = re.subn(r"&amp;(quot|amp|lt|gt|#\d+);", r"&\1;", t); count["escapes"] += n
    for name, ch in (("nbsp", "\u00a0"), ("mdash", "—"), ("laquo", "«"), ("raquo", "»")):
        t = t.replace("&amp;%s;" % name, ch)
    t, n = re.subn(r"&lt;!--", "", t); count["wiki markup"] += n
    t, n = re.subn(r"\{\{подст:ударение\s*", " ", t); count["wiki markup"] += n
    t, n = re.subn(r"\{\{?(?:[Rr]azr|rem|Реплика)\|([^{}<]*)\}\}?", r"\1", t); count["wiki markup"] += n
    t, n = re.subn(r"\{\{?(?:[Rr]azr|rem|Реплика)\||\}\}|\{\{", "", t); count["wiki markup"] += n
    t, n = re.subn(r"\s?\[\[\d+\]\]", "", t); count["wiki markup"] += n
    t, n = re.subn(r"\[\[[^\[\]|<]*\|([^\[\]<]*?)(?:\]\]|$)", r"\1", t); count["wiki markup"] += n
    t, n = re.subn(r"\[\[", "", t); count["wiki markup"] += n
    t, n = re.subn(r"(\[\d+\])\]", r"\1", t); count["wiki markup"] += n
    t, n = re.subn(r"\]\]", "", t); count["wiki markup"] += n
    t, n = re.subn(r"[\ue000-\uf8ff]", "", t); count["stray symbols"] += n
    t, n = re.subn(r"([а-яё])\?(?=[А-ЯЁ])", r"\1? ", t); count["missing spaces"] += n
    t = re.sub(r"(?<![\w])[^\W\d_]{2,}(?![\w])", fix_word, t)
    t = re.sub(r"_?[а-яА-ЯёЁ]+(?:_[а-яА-ЯёЁ]*)+", spaced, t)
    for a, b in FIXES:
        if a in t:
            count["garbled words"] += t.count(a); t = t.replace(a, b)
    return t

FIXES = []
extra = os.path.join(os.path.dirname(os.path.abspath(__file__)), "clean_texts_fixes.json")
if os.path.exists(extra):
    FIXES = json.load(open(extra, encoding="utf-8"))

def collapse_rows(t):
    """A run of verse lines that are only dots becomes one mark."""
    row = r"<v>[ \t]*(?:[.…·—–_-][ \t\u00a0]*){8,}</v>"
    t, n = re.subn(r"(?:%s\s*){2,}" % row, "<v>· · ·</v>", t)
    count["rows of dots"] += n
    return t

def main():
    books = json.load(open("private/books/index.json", encoding="utf-8"))
    changed = []
    for b in books:
        if b.get("lang") == "en" or b["filename"].startswith("english/"):
            continue
        path = ("private/books/" if b.get("restricted") else "public/books/") + b["filename"]
        if not path.endswith(".fb2") or not os.path.exists(path):
            continue
        raw = open(path, "rb").read()
        m = re.search(rb"encoding=[\"']([\w-]+)", raw[:200])
        enc = m.group(1).decode() if m else "utf-8"
        try:
            old = raw.decode(enc)
        except UnicodeDecodeError:
            old = raw.decode(enc, "surrogateescape")
        parts = re.split(r"(<binary[^>]*>.*?</binary>|<description>.*?</description>|<[^>]*>)", old, flags=re.S)
        for i in range(0, len(parts), 2):
            parts[i] = clean(parts[i])
        new = collapse_rows("".join(parts))
        if new != old:
            changed.append(path)
            if not DRY:
                if enc.lower() in ("utf-8", "utf8"):
                    open(path, "wb").write(new.encode("utf-8", "surrogateescape"))
                else:
                    open(path, "wb").write(new.encode(enc, "xmlcharrefreplace"))
    print(len(changed), "files", dict(count))
    return changed

if __name__ == "__main__":
    main()
