# Jump points for every book whose chapters have a video with captions.
#
#   python3 tools/jump_points.py            report only
#   python3 tools/jump_points.py --write    write public/books/audio-sync/ (private/ for a private book)
#   python3 tools/jump_points.py --slug X   one book only
#   python3 tools/jump_points.py --match 0.8   share of the words around an opening that must agree
#
# Each chapter's whole text is aligned to the whole stretch of transcript (see
# stanza_sync.py). A paragraph gets a jump point only when the words around its
# opening sit together in the recording. A chapter's existing map is replaced
# only if the new one agrees with it and has at least as many points.
#
# Transcripts are read from tools/vtt/, or from a packed {id: [[t, word]]}
# file named by --tokens. English-language books and Onegin are left alone.
import bisect, gzip, io, json, os, re, sys
from multiprocessing import Pool
sys.path.insert(0, "tools")
from stanza_sync import align, moment, words_with_times
from reader_chapters import reader_chapters
from scan_alignment import chapters as scan_chapters
from para_sync import spoken
from vtt_tokens import norm

TOKENS = {}
MATCH = float(sys.argv[sys.argv.index("--match") + 1]) if "--match" in sys.argv else 0.5

def heard_for(vid):
    if vid not in TOKENS:
        p = "tools/vtt/%s.ru.vtt" % vid
        TOKENS[vid] = words_with_times(p) if os.path.exists(p) else []
    return TOKENS[vid]

def split(text):
    return [w for w in (norm(x) for x in re.split(r"[\s—–-]+", text)) if w]

def supported(s, j, got, total):
    """Do most of the words around page word s land around transcript word j?"""
    window = range(max(0, s - 4), min(total, s + 12))
    near = sum(1 for i in window if i in got and abs((got[i] - j) - (i - s)) <= 6)
    return near >= MATCH * len(window)

def longest_run(points):
    """Keep the longest set of (paragraph, seconds) that never goes backwards."""
    tails, idx, back = [], [], []
    for n, (_, t) in enumerate(points):
        k = bisect.bisect_right(tails, t)
        back.append(idx[k - 1] if k else -1)
        if k == len(tails):
            tails.append(t); idx.append(n)
        else:
            tails[k] = t; idx[k] = n
    keep, n = [], idx[-1] if idx else -1
    while n >= 0:
        keep.append(points[n]); n = back[n]
    return keep[::-1]

def place(paras, span, play):
    """(map, share of the chapter's words found in the recording)."""
    times = [t for t, _ in span]
    page, first = [], []
    for p in paras:
        first.append(len(page))
        page += split(spoken(p) if play else p)
    if not page or not span:
        return {}, 0.0
    got = align(page, [w for _, w in span])
    points = []
    for k in range(len(paras)):
        s = first[k]
        end = first[k + 1] if k + 1 < len(paras) else len(page)
        if end == s:
            continue
        t, _ = moment(s, end - s, got, times)
        if t is None or not supported(s, bisect.bisect_left(times, t), got, len(page)):
            continue
        points.append((k, int(t)))
    return ({str(k): t for k, t in longest_run(points)}, len(got) / float(len(page)))

def agreement(new, old):
    shared = [k for k in new if k in old]
    if not shared:
        return None
    return sum(abs(new[k] - old[k]) <= 5 for k in shared) / float(len(shared))

def book(job):
    entry, write = job
    stats = {"made": 0, "kept": 0, "weak": 0, "notrans": 0, "error": 0,
             "before": 0, "after": 0, "disagree": []}
    fn = entry["filename"]
    path = "public/books/" + fn
    tree = "public"
    if not os.path.exists(path):
        tree = "private"
        path = "private/books/" + fn
    base = os.path.basename(fn).rsplit(".", 1)[0]
    splits = []
    for splitter in (lambda p: [c["paras"] for c in reader_chapters(p)[0]], scan_chapters):
        try:
            chs = splitter(path)
            if chs:
                splits.append(chs)
        except Exception:
            pass
    vids = entry.get("videos") or {}
    play = bool(entry.get("play")) or entry.get("category") in ("Plays", "Theatrical Performances")
    order = sorted(vids, key=int)
    for n, key in enumerate(order):
        c, v = int(key), vids[key]
        out_path = "%s/books/audio-sync/%s/%02d.json" % (tree, base, c)
        old = json.load(io.open(out_path, encoding="utf-8")) if os.path.exists(out_path) else {}
        stats["before"] += len(old)
        stats["after"] += len(old)
        heard = heard_for(v.get("youtube"))
        if not heard:
            stats["notrans"] += 1
            continue
        t0, t1 = v.get("start") or 0, v.get("end")
        if not t1 and n + 1 < len(order) and vids[order[n + 1]].get("youtube") == v.get("youtube"):
            t1 = vids[order[n + 1]].get("start")
        span = [(t, w) for t, w in heard if t0 - 3 <= t < (t1 or 1e9) + 3]
        best = None
        for chs in splits:
            if c >= len(chs):
                continue
            new, found = place(chs[c], span, play)
            agree = agreement(new, old)
            if best is None or (agree or 0) > (best[2] or 0):
                best = (new, found, agree, len(chs[c]))
            if agree is None or agree >= 0.8:
                break
        if best is None:
            stats["error"] += 1
            continue
        new, found, agree, total = best
        # A recording that is not this text, or barely matched, ships nothing.
        if found < (0.35 if old else 0.5) or len(new) < max(1, total // 4):
            stats["weak"] += 1
            continue
        if agree is not None and agree < 0.8:
            stats["disagree"].append("%s ch%d %d%%" % (base, c, 100 * agree))
            continue
        if len(new) <= len(old):
            stats["kept"] += 1
            continue
        stats["made"] += 1
        stats["after"] += len(new) - len(old)
        if write:
            os.makedirs(os.path.dirname(out_path), exist_ok=True)
            io.open(out_path, "w", encoding="utf-8").write(json.dumps(new))
    return stats

def main():
    if "--tokens" in sys.argv:
        with gzip.open(sys.argv[sys.argv.index("--tokens") + 1], "rt", encoding="utf-8") as f:
            TOKENS.update(json.load(f))
    write = "--write" in sys.argv
    books = json.load(io.open("private/books/index.json", encoding="utf-8"))
    jobs = [(e, write) for e in books
            if e.get("videos") and e.get("lang") != "en"
            and not e["filename"].endswith("Евгений Онегин.fb2")]
    if "--slug" in sys.argv:
        jobs = [j for j in jobs if j[0].get("slug") == sys.argv[sys.argv.index("--slug") + 1]]
    total = {}
    with Pool() as pool:
        for i, s in enumerate(pool.imap_unordered(book, jobs, chunksize=4)):
            for k, v in s.items():
                total[k] = total.get(k, type(v)()) + v
            if i % 100 == 99:
                print("%d/%d books" % (i + 1, len(jobs)), flush=True)
    dis = total.pop("disagree", [])
    print("chapters and points:", total)
    print("chapters left alone because old and new disagree:", len(dis), dis[:20])

if __name__ == "__main__":
    main()
