# Jump points for the start of every stanza of a verse novel, from a video's
# auto-captions. Unlike para_sync (which probes each line's opening by itself)
# the whole chapter is aligned to the whole stretch of transcript at once, and
# YouTube's per-word timings are used.
#
#   python3 tools/stanza_sync.py <transcript.ru.vtt>            report only
#   python3 tools/stanza_sync.py <transcript.ru.vtt> --write    write the maps
#
# A stanza gets a jump point only when the words around its first line pin the
# moment down; otherwise it gets none.
import difflib, io, json, re, sys
sys.path.insert(0, "tools")
from scan_alignment import chapters as fb2_chapters
from vtt_tokens import norm

BOOK = "Пушкин - Евгений Онегин"
VIDEO = "N5pdaZwE30k"
STAMP = r"(\d\d):(\d\d):(\d\d\.\d+)"

def secs(h, m, s):
    return int(h) * 3600 + int(m) * 60 + float(s)

def words_with_times(path):
    """Each caption word once, with the moment YouTube gives it."""
    out = []
    for blk in re.split(r"\n\n+", io.open(path, encoding="utf-8").read()):
        m = re.search(STAMP + r" --> " + STAMP + r"[^\n]*\n(.*)", blk, re.S)
        if not m:
            continue
        t0, t1 = secs(*m.group(1, 2, 3)), secs(*m.group(4, 5, 6))
        if t1 - t0 < 0.05:          # the frame that only repeats the last line
            continue
        line = [l for l in m.group(7).split("\n") if l.strip()]
        if not line:
            continue
        parts = re.split(r"<" + STAMP + r">", line[-1])
        t = t0
        for i in range(0, len(parts), 4):
            for w in re.sub(r"<[^>]*>", "", parts[i]).split():
                if norm(w):
                    out.append((t, norm(w)))
            if i + 3 < len(parts):
                t = secs(*parts[i + 1:i + 4])
    return out

def close(a, b):
    return a == b or (min(len(a), len(b)) > 2 and difflib.SequenceMatcher(None, a, b).ratio() >= 0.6)

def fuzzy(a, b):
    """Longest in-order pairing of near-identical words, for a short gap."""
    n, m = len(a), len(b)
    if not n or not m or n * m > 250000:
        return []
    ok = [[close(x, y) for y in b] for x in a]
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            d[i][j] = max(d[i + 1][j], d[i][j + 1], d[i + 1][j + 1] + 1 if ok[i][j] else 0)
    i = j = 0
    pairs = []
    while i < n and j < m:
        if ok[i][j] and d[i][j] == d[i + 1][j + 1] + 1:
            pairs.append((i, j)); i += 1; j += 1
        elif d[i + 1][j] >= d[i][j + 1]:
            i += 1
        else:
            j += 1
    return pairs

def align(page, heard):
    """{page word index: transcript word index}: runs of exact words first,
    then near matches inside the gaps between them."""
    sm = difflib.SequenceMatcher(None, page, heard, autojunk=False)
    runs = [b for b in sm.get_matching_blocks() if b.size >= 2]
    got, i, j = {}, 0, 0
    for a, b, size in runs + [(len(page), len(heard), 0)]:
        for x, y in fuzzy(page[i:a], heard[j:b]):
            got[i + x] = j + y
        for k in range(size):
            got[a + k] = b + k
        i, j = a + size, b + size
    return got

def moment(s, n, got, times):
    """Seconds at which page word s (first word of an n-word line) is spoken,
    and how it was found; (None, None) when it cannot be pinned down."""
    line = [(k, got[s + k]) for k in range(n) if s + k in got]
    # Its opening word and a neighbour, together in the transcript.
    if line and line[0][0] == 0:
        j = line[0][1]
        if any(0 < jj - j <= k + 2 and times[jj] - times[j] < 4 for k, jj in line[1:3]):
            return times[j], "first words"
    # A later word of the line, confirmed by another: count back from it.
    if len(line) >= 2 and line[0][0] <= 3:
        k, j = line[0]
        k2, j2 = line[1]
        start = j - k
        if start >= 0 and abs((j2 - j) - (k2 - k)) <= 1 and times[j] - times[start] < 3:
            return times[start], "counted back"
    # Or it is squeezed between two recognised words only moments apart.
    before = max((i for i in got if i < s), default=None)
    after = min((i for i in got if i >= s), default=None)
    if before is not None and after is not None:
        a, b = got[before], got[after]
        if times[b] - times[a] <= 4:
            return times[min(a + (s - before), b)], "bracketed"
    return None, None

def main():
    vtt = sys.argv[1]
    heard = words_with_times(vtt)
    books = json.load(io.open("private/books/index.json", encoding="utf-8"))
    entry = next(e for e in books if e.get("filename") == "novel/" + BOOK + ".fb2")
    chs = fb2_chapters("public/books/" + entry["filename"])
    for c, paras in enumerate(chs):
        v = entry["videos"][str(c)]
        assert v["youtube"] == VIDEO
        t0, t1 = v.get("start", 0), v.get("end") or 1e9
        span = [(t, w) for t, w in heard if t0 - 3 <= t < t1 + 3]
        times = [t for t, _ in span]
        page, first = [], []
        for p in paras:
            first.append(len(page))
            page += [w for w in (norm(x) for x in re.split(r"[\s—–-]+", p)) if w]
        got = align(page, [w for _, w in span])
        # The stanza starts are the paragraphs the English stanzas are keyed by.
        en = json.load(io.open("public/books/onegin-en/%02d.json" % (c + 1), encoding="utf-8"))
        starts = sorted(int(k) for k in en if k.isdigit())
        out, how, last = {}, {}, 0
        for k in starts:
            end = first[k + 1] if k + 1 < len(paras) else len(page)
            t, h = moment(first[k], end - first[k], got, times)
            if t is None or t <= last:
                continue
            last = t
            out[str(k)] = int(t)          # rounded down: never clips the word
            how[h] = how.get(h, 0) + 1
        path = "public/books/audio-sync/%s/%02d.json" % (BOOK, c)
        old = json.load(io.open(path, encoding="utf-8"))
        both = [abs(out[k] - old[k]) for k in out if k in old]
        print("ch %d: %d/%d stanzas (before %d) %s; words matched %d%%; "
              "of %d shared with before, %d within 3s, worst %ds" % (
              c + 1, len(out), len(starts), sum(str(k) in old for k in starts), how,
              100 * len(got) // len(page), len(both), sum(d <= 3 for d in both), max(both or [0])))
        if "--write" in sys.argv:
            io.open(path, "w", encoding="utf-8").write(json.dumps(out))

if __name__ == "__main__":
    main()
