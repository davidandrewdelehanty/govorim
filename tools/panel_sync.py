# Jump points from YouTube's own "Show transcript" panel, for videos whose
# captions were never downloaded.
#
#   python3 tools/panel_sync.py transcripts.json jobs.json [--write]
#
# transcripts.json: {video id: {"rows": [["1:02:33", "words ..."], ...]}}
# jobs.json: [{"title", "videos": {chapter: video id} | "groups": [[id, first, last]]}]
#   videos: one recording per chapter. groups: one recording across chapters
#   first..last, whose own start and end are worked out from the words.
#
# The page and the transcript are lined up on runs of four words that occur
# once in each, then word by word between those runs. A paragraph gets a jump
# point only when 80% of the words around its opening (four before, eight
# after) are found in the recording at the same place.
import bisect, collections, difflib, json, os, re, sys
sys.path.insert(0, "tools")
from reader_chapters import reader_chapters

NEED = 0.8
norm = lambda w: re.sub(r"[^а-яa-z0-9]", "", w.lower().replace("ё", "е"))
split = lambda t: [w for w in map(norm, re.split(r"[\s—–-]+", t)) if w]

def seconds(s):
    n = 0
    for part in s.split(":"): n = n * 60 + int(part)
    return n

def tokens(rows):
    """Every word with its moment, spread along its caption by letters."""
    out = []
    for i, (at, text) in enumerate(rows):
        t0 = seconds(at)
        words = split(re.sub(r"\[[^\]]*\]", " ", text))
        size = sum(map(len, words)) or 1
        gap = (seconds(rows[i + 1][0]) if i + 1 < len(rows) else t0 + size / 14.0) - t0
        gap = min(12.0, gap); done = 0
        for w in words:
            out.append((t0 + gap * done / size, w)); done += len(w)
    return out

LOOSE = False       # for a narrator who can't spell: words that only sound alike
FLAT = str.maketrans("оыэюйбвгдзжщъь", "аиеуипфктсшш  ")

def like(a, b):
    if LOOSE and a != b:
        x, y = (w.translate(FLAT).replace(" ", "") for w in (a, b))
        return 1.2 if x and y and difflib.SequenceMatcher(None, x, y).ratio() >= .7 else 0.0
    if a == b: return 2.0 if len(a) > 3 else 1.2
    n = min(len(a), len(b))
    if n < 4 or abs(len(a) - len(b)) > 3: return 0.0
    k = 0
    while k < n and a[k] == b[k]: k += 1
    return 1.4 if k >= max(4, n * .65) else 0.0

def small(P, W, p0, p1, w0, w1, got):
    n, m = p1 - p0, w1 - w0
    if not n or not m or n * m > 4000000: return
    S = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        a = P[p0 + i]; row, nxt = S[i], S[i + 1]
        for j in range(m - 1, -1, -1):
            best = nxt[j] if nxt[j] > row[j + 1] else row[j + 1]
            l = like(a, W[w0 + j])
            if l and l + nxt[j + 1] > best: best = l + nxt[j + 1]
            row[j] = best
    i = j = 0
    while i < n and j < m:
        l = like(P[p0 + i], W[w0 + j])
        if l and abs(S[i][j] - l - S[i + 1][j + 1]) < 1e-9: got[p0 + i] = w0 + j; i += 1; j += 1
        elif S[i + 1][j] >= S[i][j] - 1e-9: i += 1
        else: j += 1

def line_up(P, W):
    where = lambda T: {k: v[0] for k, v in _runs(T).items() if len(v) == 1}
    a, b = where(P), where(W)
    pairs = sorted((a[k], b[k]) for k in a if k in b)
    tails, idx, prev = [], [], {}
    for n, (_, w) in enumerate(pairs):                       # longest rising run
        k = bisect.bisect_left(tails, w)
        if k == len(tails): tails.append(w); idx.append(n)
        else: tails[k] = w; idx[k] = n
        prev[n] = idx[k - 1] if k else None
    keep, n = [], idx[-1] if idx else None
    while n is not None: keep.append(pairs[n]); n = prev[n]
    keep.reverse()
    got = {}
    for p, w in keep:
        for q in range(4): got[p + q] = w + q
    marks = [(-1, -1)] + sorted(got.items()) + [(len(P), len(W))]
    for (p0, w0), (p1, w1) in zip(marks, marks[1:]):
        if p1 - p0 > 1 and w1 - w0 > 1: small(P, W, p0 + 1, p1, w0 + 1, w1, got)
    return got

def _runs(T):
    d = collections.defaultdict(list)
    for i in range(len(T) - 3): d[" ".join(T[i:i + 4])].append(i)
    return d

def opening(got, s, n, reach=6):
    for q in range(s, min(n, s + reach)):
        if q in got: return max(0, got[q] - (q - s))
    return None

def place(chapters, toks):
    """[{paragraph: seconds}], [first moment, last moment], share of words found — per chapter."""
    T = [t for t, _ in toks]; W = [w for _, w in toks]
    P, starts, spans = [], [], []
    for paras in chapters:
        a = len(P); st = []
        for p in paras: st.append(len(P)); P += split(p)
        starts.append(st); spans.append((a, len(P)))
    got = line_up(P, W); out = []
    for st, (a, b) in zip(starts, spans):
        marks, last = {}, -1
        for k, s in enumerate(st):
            if s >= b or (k + 1 < len(st) and st[k + 1] == s): continue
            j = opening(got, s, b)
            if j is None: continue
            near = range(max(0, s - 4), min(len(P), s + 8))
            ok = sum(1 for q in near if q in got and abs(got[q] - j - (q - s)) <= 5)
            t = max(0, int(T[j] - .3))
            if ok >= NEED * len(near) and t > last: marks[str(k)] = t; last = t
        inside = [q for q in range(a, b) if q in got]
        first = T[max(0, got[inside[0]] - (inside[0] - a))] if inside else None
        final = T[min(len(T) - 1, got[inside[-1]])] if inside else None
        out.append((marks, first, final, len(inside) / float(b - a or 1)))
    return out

def main():
    caps = json.load(open(sys.argv[1], encoding="utf-8")); jobs = json.load(open(sys.argv[2], encoding="utf-8"))
    write = "--write" in sys.argv
    path = "private/books/index.json"
    raw = open(path, encoding="utf-8").read(); books = json.loads(raw)
    for job in jobs:
        b = [x for x in books if x["title"] == job["title"]][0]
        root = next(r for r in ("public", "private") if os.path.exists("%s/books/%s" % (r, b["filename"])))
        chs = [c["paras"] for c in reader_chapters("%s/books/%s" % (root, b["filename"]))[0]]
        base = os.path.basename(b["filename"]).rsplit(".", 1)[0]; d = "%s/books/audio-sync/%s" % (root, base)
        done = {}; vids = {}
        for c, vid in sorted((job.get("videos") or {}).items(), key=lambda x: int(x[0])):
            rows = (caps.get(vid) or {}).get("rows")
            vids[c] = {"youtube": vid}
            if rows: done[int(c)] = place([chs[int(c)]], tokens(rows))[0]
        for vid, a, z in job.get("groups") or []:
            rows = (caps.get(vid) or {}).get("rows")
            if not rows: print("  no transcript", vid); continue
            res = place(chs[a:z + 1], tokens(rows))
            global LOOSE
            for c in job.get("loose", []):              # one chapter in its known stretch of the recording
                v = b["videos"][str(c)]; LOOSE = True
                res[c - a] = place([chs[c]], [x for x in tokens(rows) if v["start"] - 2 <= x[0] < v["end"]])[0]; LOOSE = False
            for n, r in enumerate(res):
                done[a + n] = r
                nxt = res[n + 1][1] if n + 1 < len(res) else None
                vids[str(a + n)] = {"youtube": vid, "start": max(0, int((r[1] or 0) - 1))}
                if nxt: vids[str(a + n)]["end"] = max(0, int(nxt - 1))
                elif r[2]: vids[str(a + n)]["end"] = int(r[2]) + 6
        # "partial": chapters whose recording is known to cover only their beginning
        good = {c: r for c, r in done.items() if (r[3] >= .5 or c in job.get("partial", [])) and r[0]}
        n = sum(len(r[0]) for r in good.values()); all_ = sum(len(c) for c in chs)
        print("## %s: %d of %d chapters, %d jump points for %d paragraphs" % (job["title"], len(good), len(chs), n, all_))
        for c in sorted(done):
            m, a, z, f = done[c]
            print("  ch%d paras %d points %d words %d%% %s-%s%s" % (c, len(chs[c]), len(m), 100 * f, a and int(a), z and int(z), "" if c in good else "  LEFT OUT"))
        if write:
            os.makedirs(d, exist_ok=True)
            for c, r in good.items(): json.dump(r[0], open("%s/%02d.json" % (d, c), "w"))
            if job.get("set"): b["videos"] = {k: vids[k] for k in sorted(vids, key=int)}
    if write:
        text = json.dumps(books, ensure_ascii=False, indent=2)
        open(path, "w", encoding="utf-8").write(text + ("\n" if raw.endswith("\n") else ""))

if __name__ == "__main__":
    main()
