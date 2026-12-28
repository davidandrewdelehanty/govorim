#!/usr/bin/env python3
"""Move chapter recordings back to the first paragraph that is really read.

Several hundred chapters start their recording at their first jump point, and
that jump point is not the first paragraph: the opening lines are on the page
but the player begins after them. This finds those chapters, gets the videos'
Russian captions, and looks in the captions just before the present start for
the missing paragraphs.

    python3 tools/fix_starts.py              download, then correct
    python3 tools/fix_starts.py --dry-run    download, report, change nothing
    python3 tools/fix_starts.py --offline    use only the captions already here

Captions are kept in tools/vtt/, so it can be stopped (Ctrl-C) and run again
at any time; it carries on where it left off. Nothing is written until the
downloads are over. yt-dlp is the only thing needed besides Python.

A start is moved only if ALL of this holds; otherwise the chapter is left
exactly as it is and the report says why:
  * the paragraph at the present jump point is heard where the map says it is;
  * the missing text is heard running straight into it, at least 70% of its
    words, with about as many words spoken as are printed;
  * its opening words are pinned to a moment, after everything known to
    belong to the chapter before, and the words heard from that very second
    are compared with the page once more;
  * nothing above it on the page could be story (only headings, epigraphs,
    dedications and the like).
Chapters set by ear ("manual") are never touched.

Writes private/books/index.json, public/books/audio-sync/ and the report,
tools/fix-starts-report.tsv.
"""
import argparse, bisect, difflib, io, json, os, re, shutil, subprocess, sys, time
import xml.etree.ElementTree as ET
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))
from reader_chapters import reader_chapters, ln, text_of
from stanza_sync import align, moment, words_with_times
from para_sync import spoken
from vtt_tokens import norm

INDEX = "private/books/index.json"
SYNC = "public/books/audio-sync"
VTT = "tools/vtt"
NONE = VTT + "/no-russian-captions.txt"
REPORT = "tools/fix-starts-report.tsv"


def words(t):
    return [w for w in (norm(x) for x in re.split(r"[\s—–-]+", t or "")) if w]


def heading_like(p, heading):
    """A chapter number, a title, a row of numerals: never the story itself."""
    s = p.strip(" .*—–-«»‎")
    if not s or not re.search(r"[A-Za-zА-Яа-яЁё]", s):
        return True
    if re.fullmatch(r"(?:(?:[IVXLCDMХІ]+|Примечания)[\s·•|.]*)+", s):
        return True
    return p.isupper() or bool(re.fullmatch(r"(глава|часть)\s+\S+(\s+\S+)?", s, re.I)) \
        or bool(heading) and s.lower() == heading.strip(" .").lower()


def front_like(p, heading, tagged):
    """Something printed above a story rather than part of it."""
    if p in tagged or heading_like(p, heading):
        return True
    return bool(re.match(r"^\s*(посвящ|памяти\s|эпиграф|перевод с |из воспоминаний )", p, re.I)
                or re.fullmatch(r"\W*(рассказ|повесть|очерк|сказка|роман|поэма|сценка|этюд)\W*", p, re.I))


def tagged_front(path):
    out = set()
    try:
        for el in ET.parse(path).getroot().iter():
            if ln(el) in ("epigraph", "annotation"):
                out.update(text_of(q) for q in el.iter() if ln(q) in ("p", "v", "text-author", "subtitle"))
    except ET.ParseError:
        pass
    return out


def base_of(entry):
    return re.sub(r"\.[^.]+$", "", entry["filename"].split("/")[-1])


def sync_path(base, ci):
    return "%s/%s/%02d.json" % (SYNC, base, ci)


def load(path):
    return json.load(io.open(path, encoding="utf-8"))


def candidates(books):
    """Chapters whose recording starts on a jump point that has text above it."""
    listed = load("src/audio-start.json") if os.path.exists("src/audio-start.json") else {}
    out = []
    for e in books:
        vids = e.get("videos")
        if not isinstance(vids, dict) or not e.get("filename", "").endswith(".fb2"):
            continue
        base = base_of(e)
        if base.startswith("en-") or not os.path.isdir(SYNC + "/" + base):
            continue
        maps = {}
        for c, v in vids.items():
            if isinstance(v, dict) and v.get("youtube") and os.path.exists(sync_path(base, int(c))):
                m = {int(k): t for k, t in load(sync_path(base, int(c))).items()}
                if m:
                    maps[int(c)] = m
        late = [c for c, m in maps.items()
                if min(m) > 0 and abs(m[min(m)] - (vids[str(c)].get("start") or 0)) <= 3
                and str(c) not in listed.get(base, {})]
        if not late:
            continue
        path = next((p + e["filename"] for p in ("public/books/", "private/books/")
                     if os.path.exists(p + e["filename"])), None)
        if not path:
            continue
        try:
            chs = reader_chapters(path)[0]
        except Exception as x:
            print("  cannot read %s: %s" % (path, x))
            continue
        tagged = tagged_front(path)
        for c in sorted(late):
            k = min(maps[c])
            if c >= len(chs) or k >= len(chs[c]["paras"]):
                continue
            ps, head = chs[c]["paras"], chs[c].get("heading") or ""
            if all(heading_like(p, head) for p in ps[:k]):
                continue
            out.append(dict(entry=e, base=base, c=c, k=k, paras=ps, head=head, tagged=tagged,
                            map=maps[c], maps=maps, vid=vids[str(c)]["youtube"], play=bool(e.get("play"))))
    return out


# ── captions ──────────────────────────────────────────────────────────────

def vtt_path(vid):
    return "%s/%s.ru.vtt" % (VTT, vid)


def download(vids):
    os.makedirs(VTT, exist_ok=True)
    none = set(io.open(NONE).read().split()) if os.path.exists(NONE) else set()
    todo = [v for v in vids if not os.path.exists(vtt_path(v)) and v not in none]
    print("%d videos: %d captions already here, %d known to have none, %d to download"
          % (len(vids), sum(os.path.exists(vtt_path(v)) for v in vids), len(none & set(vids)), len(todo)))
    if not todo:
        return
    if not shutil.which("yt-dlp"):
        sys.exit("yt-dlp is not installed here. Install it with:  python3 -m pip install -U yt-dlp")
    failed = in_a_row = waits = 0
    for n, vid in enumerate(todo, 1):
        r = subprocess.run(["yt-dlp", "--ignore-config", "--write-sub", "--write-auto-sub",
                            "--sub-langs", "ru,ru-orig", "--sub-format", "vtt", "--skip-download",
                            "--no-warnings", "--no-progress", "--retries", "3",
                            "-o", VTT + "/%(id)s.%(ext)s", "--", vid],
                           capture_output=True, text=True, errors="replace")
        orig = "%s/%s.ru-orig.vtt" % (VTT, vid)
        if os.path.exists(orig):
            # The recording's own Russian; plain "ru" can be a copy of it.
            os.replace(orig, vtt_path(vid))
        said = (r.stdout + r.stderr).strip()
        if os.path.exists(vtt_path(vid)):
            got, in_a_row = "ok", 0
        elif r.returncode == 0:
            got, in_a_row = "no Russian captions", 0
            io.open(NONE, "a").write(vid + "\n")
        else:
            got = (said.splitlines() or ["failed"])[-1][:110]
            failed += 1
            gone = re.search(r"unavailable|private|removed|not available", said, re.I)
            in_a_row = 0 if gone else in_a_row + 1
        print("  %d/%d  %s  %s" % (n, len(todo), vid, got), flush=True)
        if in_a_row >= 4:
            waits += 1
            if waits > 3:
                print("\nYouTube keeps refusing. Stopping the downloads here and going on with what came down.")
                print("Update yt-dlp, wait an hour or so and run this again; it will fetch only the rest.\n")
                return
            print("  YouTube is refusing; waiting 5 minutes (%d of 3)" % waits, flush=True)
            time.sleep(300)
            in_a_row = 0
        time.sleep(1.5)
    if failed:
        print("%d could not be fetched; running this again will retry them." % failed)


HEARD = {}


def heard(vid):
    if vid not in HEARD:
        HEARD.clear()                       # one recording in memory at a time
        HEARD[vid] = words_with_times(vtt_path(vid))
    return HEARD[vid]


# ── the check ─────────────────────────────────────────────────────────────

def opens_with(want, ts, ws, sec):
    """Is what is heard from this second on really these opening words? Asked
    afresh of the captions, whatever the alignment believed."""
    want = want[:8]
    i = bisect.bisect_left(ts, sec - 0.3)
    got = ws[i:i + len(want) + 2]
    if not want or not got:
        return False
    one = "".join(want)
    return max(difflib.SequenceMatcher(None, one, "".join(got[s:s + len(want)]), autojunk=False).ratio()
               for s in range(3)) >= 0.65


def check(x):
    """(new start, {paragraph: seconds}, note) or (None, None, why not)."""
    v = x["entry"]["videos"][str(x["c"])]
    if v.get("manual"):
        return None, None, "set by ear, left alone"
    toks = heard(x["vid"])
    if not toks:
        return None, None, "captions empty"
    k, m = x["k"], x["map"]
    t = m[k]
    say = (lambda p: words(spoken(p))) if x["play"] else words
    pre = [say(p) for p in x["paras"][:k]]
    total = sum(map(len, pre))
    if total > 1500:
        return None, None, "too much text above the jump point"
    # Not before the last thing known to belong to another chapter.
    floor = max([max(mm.values()) for c, mm in x["maps"].items()
                 if c != x["c"] and x["entry"]["videos"][str(c)]["youtube"] == x["vid"]
                 and max(mm.values()) < t] or [0])
    lo_t = max(floor, t - total / 1.0 - 45)
    times = [a for a, _ in toks]
    lo, hi = bisect.bisect_left(times, lo_t), bisect.bisect_left(times, t + 40)
    span = toks[lo:hi]
    if len(span) < 8:
        return None, None, "nothing said before the jump point"
    anchor = []
    for p in x["paras"][k:k + 6]:
        anchor += say(p)
        if len(anchor) >= 40:
            break
    anchor = anchor[:40]
    page, first = [], []
    for p in pre:
        first.append(len(page))
        page += p
    first.append(len(page))
    ts, ws = [a for a, _ in span], [w for _, w in span]
    # The anchor first, by itself: is the present jump point where it says?
    near = [i for i, a in enumerate(ts) if a >= t - 8]
    if not near:
        return None, None, "nothing said at the jump point"
    a0 = near[0]
    got = align(anchor, ws[a0:])
    n0 = min(len(anchor), 12)
    ta, _ = moment(0, n0, got, ts[a0:])
    if ta is None or abs(ta - t) > 4 or sum(i in got for i in range(len(anchor))) < 0.6 * len(anchor):
        return None, None, "present jump point not confirmed"
    at = a0 + min(got[i] - i for i in range(3) if i in got) if any(i in got for i in range(3)) \
        else a0 + bisect.bisect_left(ts[a0:], ta)
    before_w, before_t = ws[:max(at, 0)], ts[:max(at, 0)]
    if not before_w:
        return None, None, "nothing said before the jump point"
    got = align(page, before_w)
    # The earliest paragraph from which everything is heard, unbroken, up to
    # the jump point.
    best = None
    for s in range(k):
        n = len(pre[s])
        if n == 0:
            continue
        ts0, how = moment(first[s], n, got, before_t)
        if ts0 is None or how == "bracketed":
            continue
        run = len(page) - first[s]
        j0 = bisect.bisect_left(before_t, ts0)
        spoken_n = len(before_w) - j0
        hit = sum(1 for i in range(first[s], len(page)) if i in got and got[i] >= j0)
        if hit < 4 or hit < 0.7 * run:
            continue
        if not 0.75 <= spoken_n / float(run) <= 1.34 and abs(spoken_n - run) > 3:
            continue
        own = sum(1 for i in range(first[s], first[s + 1]) if i in got)
        if own < 0.6 * n or not 0.8 <= run / max(0.5, t - ts0) <= 4.5:
            continue
        # The end must run into the jump point, not stop short of it.
        tail = [got[i] for i in range(max(first[s], len(page) - 6), len(page)) if i in got]
        if not tail or len(before_w) - max(tail) > 5:
            continue
        best = (s, ts0, hit, run)
        break
    if not best:
        some = len(got) / float(max(1, len(page)))
        return None, None, "opening not read before the jump point" if some < 0.35 else "heard only in part"
    s, ts0, hit, run = best
    above = [p for p in x["paras"][:s] if not front_like(p, x["head"], x["tagged"])]
    if above:
        return None, None, "found from paragraph %d, but text above it was not heard" % s
    new = int(ts0)                          # rounded down: never clips the word
    if new >= t or new < floor:
        return None, None, "found, but overlaps the chapter before"
    flow = page + anchor                    # the opening may run past its paragraph
    if not opens_with(flow[first[s]:], ts, ws, new):
        return None, None, "found, but the words at that moment do not match"
    add, last = {s: new}, new
    for i in range(s + 1, k):
        n = len(pre[i])
        ti, how = moment(first[i], n, got, before_t) if n else (None, None)
        if ti is not None and how != "bracketed" and last < int(ti) < t \
                and opens_with(flow[first[i]:], ts, ws, int(ti)):
            add[i] = last = int(ti)
    return new, add, "%d of %d words heard" % (hit, run)


def apply(x, new, add):
    vids = x["entry"]["videos"]
    old = vids[str(x["c"])].get("start") or 0
    # Whatever ended where this chapter used to begin now ends earlier.
    for c, v in vids.items():
        if c != str(x["c"]) and isinstance(v, dict) and v.get("youtube") == x["vid"] \
                and v.get("end") and new < v["end"] <= old + 3 and (v.get("start") or 0) < new:
            v["end"] = new
    v = vids[str(x["c"])]
    if new:
        v["start"] = new
    else:
        v.pop("start", None)
    x["map"].update(add)
    path = sync_path(x["base"], x["c"])
    text = json.dumps({str(k): x["map"][k] for k in sorted(x["map"])})
    io.open(path, "w", encoding="utf-8", newline="\n").write(text)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true", help="report only; change nothing")
    ap.add_argument("--offline", action="store_true", help="download nothing")
    ap.add_argument("--book", help="only books whose title or file name contains this")
    a = ap.parse_args()
    books = load(INDEX)
    print("Reading the library (a minute or two)...", flush=True)
    todo = candidates(books)
    if a.book:
        todo = [x for x in todo if a.book.lower() in (x["entry"]["title"] + " " + x["base"]).lower()]
    print("%d chapters in %d works begin after their own opening lines"
          % (len(todo), len({x["base"] for x in todo})))
    if not a.offline:
        try:
            download(sorted({x["vid"] for x in todo}))
        except KeyboardInterrupt:
            sys.exit("\nStopped. Nothing was changed; run it again to carry on.")
    rows, why, moved = [], Counter(), []
    for x in sorted(todo, key=lambda x: (x["vid"], x["map"][x["k"]])):
        if not os.path.exists(vtt_path(x["vid"])):
            new, add, note = None, None, "no captions"
        else:
            new, add, note = check(x)
        old = x["map"][x["k"]]
        if new is not None:
            moved.append((x, new, add))
            why["corrected"] += 1
        else:
            why[re.sub(r"\d+", "N", note)] += 1
        rows.append((x["entry"]["title"], str(x["c"] + 1), x["vid"], "corrected" if new is not None else "left",
                     str(old), "" if new is None else str(new), note,
                     re.sub(r"\s+", " ", x["paras"][min(add) if add else 0])[:70]))
    if not a.dry_run:
        for x, new, add in moved:
            apply(x, new, add)
        if moved:
            io.open(INDEX, "w", encoding="utf-8", newline="\n").write(
                json.dumps(books, ensure_ascii=False, indent=2) + "\n")
    rows.sort(key=lambda r: (r[3], r[0], int(r[1])))
    io.open(REPORT, "w", encoding="utf-8", newline="\n").write(
        "work\tchapter\tvideo\tresult\told start\tnew start\tnote\topening\n"
        + "".join("\t".join(c.replace("\t", " ") for c in r) + "\n" for r in rows))
    print()
    for reason, n in why.most_common():
        print("%5d  %s" % (n, reason))
    print("\nDetails: " + REPORT)
    print("Dry run: nothing was changed." if a.dry_run else
          "%d chapters corrected." % len(moved))


if __name__ == "__main__":
    main()
