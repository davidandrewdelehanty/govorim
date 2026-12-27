# When an edit to a book's text removes or adds paragraphs, everything stored
# by paragraph number — jump points, English lines, footnotes — has to move
# with it. This compares the text at an earlier commit with the text now and
# re-numbers those files.
#
#   python3 tools/rekey_paras.py <commit before the edit> <book.fb2> [...] [--write]
#
# With --check and no books, lists every book whose paragraphs or chapters
# differ from that commit. RUN THIS BEFORE PUSHING ANY EDIT TO THE TEXTS.
import difflib, glob, json, os, re, subprocess, sys, tempfile
sys.path.insert(0, "tools")
from reader_chapters import reader_chapters

def old_file(rev, path):
    """The book as it was, wherever it then lived."""
    for p in (path, path.replace("private/", "public/", 1), path.replace("public/", "private/", 1)):
        r = subprocess.run(["git", "show", "%s:%s" % (rev, p)], capture_output=True)
        if r.returncode == 0:
            t = os.path.join(tempfile.gettempdir(), "old-%d.fb2" % os.getpid()); open(t, "wb").write(r.stdout); return t

plain = lambda p: re.sub(r"[^а-яa-z0-9]", "", p.lower().replace("ё", "е"))

def mapping(a, b):
    A, B = [plain(p) or "." for p in a], [plain(p) or "." for p in b]; m = {}
    for op, i, j, k, l in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
        if op == "equal" or (op == "replace" and j - i == l - k):
            for n in range(j - i): m[i + n] = k + n
    return m

def main():
    rev = sys.argv[1]; write = "--write" in sys.argv
    books = [a for a in sys.argv[2:] if not a.startswith("--")]
    cat = json.load(open("private/books/index.json", encoding="utf-8"))
    if "--check" in sys.argv: books = sorted(glob.glob("p*/books/novel/*.fb2"))
    bad = 0
    for f in books:
        o = old_file(rev, f)
        if not o or open(o, "rb").read() == open(f, "rb").read(): continue
        try: a, b = [[c["paras"] for c in reader_chapters(x)[0]] for x in (o, f)]
        except Exception as e: print("can't read", f, e); continue
        if [len(c) for c in a] == [len(c) for c in b]: continue
        bad += 1
        if "--check" in sys.argv:
            print(os.path.basename(f), "CHAPTERS %d -> %d" % (len(a), len(b)) if len(a) != len(b) else [(i, len(x), len(y)) for i, (x, y) in enumerate(zip(a, b)) if len(x) != len(y)]); continue
        if len(a) != len(b): print("SKIPPED, the chapters themselves changed:", f); continue
        base = os.path.basename(f)[:-4]; e = [x for x in cat if os.path.basename(x["filename"]) == os.path.basename(f)]
        dirs = [("p*/books/audio-sync/" + glob.escape(base), 0), ("p*/books/notes/" + glob.escape(base), 0)]
        if e and e[0].get("parallelEn"): dirs.append(("p*/books/" + e[0]["parallelEn"], 1))
        for pat, first in dirs:
            for d in glob.glob(pat):
                for c, (x, y) in enumerate(zip(a, b)):
                    if len(x) == len(y): continue
                    p = "%s/%02d.json" % (d, c + first)
                    if not os.path.exists(p): continue
                    old = json.load(open(p, encoding="utf-8")); m = mapping(x, y)
                    new = {str(m[int(k)]) if k.isdigit() else k: v for k, v in old.items() if not k.isdigit() or int(k) in m}
                    lost = [k for k in old if k.isdigit() and int(k) not in m]
                    print("%s: %d kept, %d dropped %s" % (p, len(new), len(lost), lost[:6]))
                    if write: open(p, "w", encoding="utf-8").write(json.dumps(new, ensure_ascii=False))
    print(bad, "book(s) with changed numbering")

if __name__ == "__main__": main()
